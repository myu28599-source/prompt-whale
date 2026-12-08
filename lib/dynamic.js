/**
* 动态品类适配（瘦身版）：全品类支持，但不为每个品类预先写一套代码。
*
* 设计（2026-12-08 与用户讨论后定稿）：
* 1. 规则分类（零成本）：头部品类用本地正则命中，槽位清单内置，不调 API。
* 2. 单次调用：未命中的长尾品类，不单独发一次「分类请求」，而是把
* 「先在内部生成该品类的槽位清单、再按清单优化」写进同一次优化请求的
* system 指令；模型在输出末尾附一行 WHALE_META 把它生成的品类模板
* 回传，服务端剥离并缓存 —— 下次同类任务直接命中缓存，不再动态生成。
* 3. 模板缓存靠流量自己长：缓存条目 = {category, slots, keywords}，
* 靠 keywords 在原文中的命中来复用；条数上限 LRU 淘汰，不做评测平台。
* 4. 模型档位只查一张写死的表：目标模型强 → 极简（少干预）；
* 标签式模型（SD 系）→ 详细 + 标签倾向；未知 → 标准。
* 档位只控制「最多补几个缺失槽位」，不控制别的。
*
* 本模块纯逻辑、无 IO：缓存的读写落盘由 index.js 负责。
* @module lib/dynamic
*/

/** 头部品类：内置槽位。顺序即匹配优先级（更具体的在前）。 */
export const BUILTIN_CATEGORIES = [
{
id: 'code', label: '代码',
slots: ['编程语言与运行环境', '输入与输出', '功能需求', '边界情况', '性能或兼容要求'],
re: /(?:代码|编程|函数|脚本|程序|bug|报错|接口实现|算法|python|javascript|typescript|java\b|golang|rust|sql)/i,
},
{
id: 'video', label: '视频',
slots: ['主体与场景', '镜头运动', '动作与节奏', '时长', '转场与风格'],
re: /(?:视频|短片|镜头|分镜|运镜|短视频|动画片|vlog)/i,
},
{
id: 'image', label: '生图',
slots: ['主体特征', '动作或姿态', '场景', '配色或画风', '构图'],
re: /(?:图片|图像|插画|海报|头像|壁纸|照片|画一|生成图|生图|绘图|midjourney|stable diffusion|comfyui)/i,
},
{
id: 'translation', label: '翻译',
slots: ['源语言与目标语言', '语气与受众', '专有名词处理', '输出格式'],
re: /(?:翻译|译成|译为|translate)/i,
},
{
id: 'data', label: '数据处理',
slots: ['数据来源与格式', '处理规则', '输出格式', '异常数据处理'],
re: /(?:表格|excel|csv|数据集|数据清洗|统计|汇总数据|字段)/i,
},
{
id: 'roleplay', label: '角色扮演',
slots: ['角色身份与性格', '世界观或背景', '互动规则', '语气风格'],
re: /(?:扮演|角色扮演|人设|roleplay|cosplay)/i,
},
{
id: 'writing', label: '写作',
slots: ['主题与目的', '受众', '语气风格', '篇幅', '结构或格式'],
re: /(?:写一|写篇|作文|文案|邮件|文章|故事|小说|诗歌|演讲稿|报告|总结|大纲|小红书|公众号)/,
},
{
id: 'analysis', label: '分析问答',
slots: ['问题背景', '分析维度', '结论形式', '输出格式'],
re: /(?:分析|对比|评价|解释|为什么|如何理解|优缺点|方案)/,
},
];

/** 目标模型档位表（写死，不做数据库）。强模型少干预，SD 系给标签式详细版。 */
export const MODEL_TIERS = ['minimal', 'standard', 'detailed'];

const STRONG_MODEL_RE = /(?:midjourney|flux|gpt-?[45]|claude|gemini|deepseek-(?:v3|r1|chat)|qwen[\w-]*max|即梦|可灵|kling|imagen|dall-?e|sora)/i;
const TAG_MODEL_RE = /(?:stable[\s-]?diffusion|\bsd[\s-]?(?:1\.5|xl)?\b|sdxl|comfyui|automatic1111|webui)/i;

/**
* 按目标模型名定档。空 / 未知 → standard。
* @returns {'minimal'|'standard'|'detailed'}
*/
export function resolveModelTier(targetModel) {
const name = String(targetModel || '').trim();
if (!name) return 'standard';
if (TAG_MODEL_RE.test(name)) return 'detailed';
if (STRONG_MODEL_RE.test(name)) return 'minimal';
return 'standard';
}

/** 每档最多允许优化器新补的缺失槽位数（已有内容不占预算）。 */
export const TIER_SLOT_BUDGET = { minimal: 3, standard: 5, detailed: 7};

const MAX_SLOTS = 7;
const MAX_CACHED_TEMPLATES = 100;

function cleanShortString(value, max) {
if (typeof value!== 'string') return '';
return value.trim().replace(/\s+/g, ' ').slice(0, max);
}

/** 校验并清洗一份（模型回传的）品类模板；不合法返回 null。 */
export function sanitizeTemplate(raw) {
if (!raw || typeof raw!== 'object') return null;
const category = cleanShortString(raw.category, 32);
if (category.length < 2) return null;
const slots = [];
for (const s of Array.isArray(raw.slots)? raw.slots: []) {
const v = cleanShortString(s, 24);
if (v &&!slots.includes(v)) slots.push(v);
if (slots.length >= MAX_SLOTS) break;
}
if (slots.length < 2) return null;
const keywords = [];
for (const k of Array.isArray(raw.keywords)? raw.keywords: []) {
const v = cleanShortString(k, 16).toLowerCase();
if (v &&!keywords.includes(v)) keywords.push(v);
if (keywords.length >= 5) break;
}
return { category, slots, keywords};
}

/** 在缓存模板里按 keywords 命中找可复用的一份（命中词最多者优先）。 */
export function matchCachedTemplate(text, templates) {
const t = String(text || '').toLowerCase();
if (!t ||!Array.isArray(templates)) return null;
let best = null;
let bestHits = 0;
for (const raw of templates) {
const tpl = sanitizeTemplate(raw);
if (!tpl ||!tpl.keywords.length) continue;
const hits = tpl.keywords.filter((k) => t.includes(k)).length;
if (hits > bestHits) { best = tpl; bestHits = hits;}
}
return best;
}

/** 把新模板并入缓存数组：同名替换并置顶，总数超限丢最旧。返回新数组（不改入参）。 */
export function upsertTemplate(templates, rawTemplate) {
const tpl = sanitizeTemplate(rawTemplate);
if (!tpl) return Array.isArray(templates)? [...templates]: [];
const rest = (Array.isArray(templates)? templates: [])
.map((x) => sanitizeTemplate(x))
.filter((x) => x && x.category!== tpl.category);
return [tpl,...rest].slice(0, MAX_CACHED_TEMPLATES);
}

/**
* 规划一次优化的品类策略（纯本地、零调用）。
* @param {string} text 原始提示词
* @param {{task?:string, targetModel?:string, templates?:Array}} [opts]
* @returns {{category:string, categoryLabel:string, source:'builtin'|'cache'|'dynamic',
* slots:string[], tier:string, slotBudget:number}}
*/
export function planOptimization(text, { task, targetModel, templates} = {}) {
const tier = resolveModelTier(targetModel);
const slotBudget = TIER_SLOT_BUDGET[tier];
const t = String(text || '');

if (task === 'image') {
const cat = BUILTIN_CATEGORIES.find((c) => c.id === 'image');
return { category: cat.id, categoryLabel: cat.label, source: 'builtin', slots: [...cat.slots], tier, slotBudget};
}
for (const cat of BUILTIN_CATEGORIES) {
if (cat.re.test(t)) {
return { category: cat.id, categoryLabel: cat.label, source: 'builtin', slots: [...cat.slots], tier, slotBudget};
}
}
const cached = matchCachedTemplate(t, templates);
if (cached) {
return { category: cached.category, categoryLabel: cached.category, source: 'cache', slots: [...cached.slots], tier, slotBudget};
}
return { category: 'dynamic', categoryLabel: '动态品类', source: 'dynamic', slots: [], tier, slotBudget};
}

const TIER_TEXT = {
minimal: '目标模型理解与补全能力强：少干预，以保留原意和语气为主，最多补下面清单里最关键的缺失项，不要通篇扩写。',
standard: '按下面清单检查缺失项，缺什么补什么，已有的不重写，补完即停。',
detailed: '目标模型偏弱或吃标签式输入：把清单里的缺失项逐条写清，特征、动作、约束分开陈述，必要时可用短语/标签式表达。',
};

/**
* 把品类策略变成追加到 system 末尾的指令片段。
* 关键约束：全程只许一次模型调用 —— 动态品类也在本次输出内顺带完成
* 槽位生成，并用 WHALE_META 尾行回传模板供缓存，禁止要求二次调用。
*/
export function buildDynamicDirective(plan) {
if (!plan) return '';
const lines = [''];
if (plan.source === 'dynamic') {
lines.push(
'本次任务不属于常见品类。请在同一次回答内先在内部判断它所属的品类、并为该品类拟一份不超过 5 项的检查清单（主体/目标/约束/输出格式等该品类真正需要的维度），再按清单优化；不要把判断过程写进正文。',
TIER_TEXT[plan.tier] || TIER_TEXT.standard,
'在全部输出的最后，另起一行原样输出模板回传行（供系统缓存该品类模板，正文里不要提及它）：',
'<<<WHALE_META {"category":"品类名(2-12字)","slots":["槽位1","槽位2","槽位3"],"keywords":["触发词1","触发词2"]}>>>',
'slots 写你本次实际使用的检查清单（2-7 项、每项不超过 12 字），keywords 写 2-5 个能代表该品类的触发词。',
);
} else {
lines.push(
`本次任务品类：${plan.categoryLabel}（来源：${plan.source === 'cache'? '缓存模板': '内置模板'}）。`,
`检查清单（只补缺失项，最多新补 ${plan.slotBudget} 项，已有内容不重写）：${plan.slots.join(' / ')}。`,
TIER_TEXT[plan.tier] || TIER_TEXT.standard,
'不要输出检查清单本身，也不要输出任何 WHALE_META 行。',
);
}
return lines.join('\n');
}

/** 把动态指令追加进已构造好的请求（与 appendImageDirective 同款用法）。 */
export function appendDynamicDirective(request, plan) {
if (!request ||!plan) return request;
const directive = buildDynamicDirective(plan);
if (!directive) return request;
return {...request, system: `${request.system || ''}\n\n${directive}`};
}

const META_RE = /<<<WHALE_META\s*(\{[\s\S]*?\})\s*>>>/;

/**
* 从模型原始输出里剥离 WHALE_META 尾行并解析模板。
* @returns {{text:string, template:object|null}}
*/
export function parseWhaleMeta(raw) {
const text = typeof raw === 'string'? raw: '';
const m = META_RE.exec(text);
if (!m) return { text, template: null};
let template = null;
try { template = sanitizeTemplate(JSON.parse(m[1]));} catch { template = null;}
return { text: text.replace(META_RE, '').trimEnd(), template};
}
