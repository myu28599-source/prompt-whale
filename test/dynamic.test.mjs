import test from 'node:test';
import assert from 'node:assert/strict';
import {
planOptimization,
resolveModelTier,
buildDynamicDirective,
appendDynamicDirective,
parseWhaleMeta,
sanitizeTemplate,
matchCachedTemplate,
upsertTemplate,
TIER_SLOT_BUDGET,
} from '../lib/dynamic.js';

test('规则分类：头部品类零成本命中内置槽位', () => {
const code = planOptimization('帮我写一个 python 函数，处理异常输入');
assert.equal(code.category, 'code');
assert.equal(code.source, 'builtin');
assert.ok(code.slots.includes('编程语言与运行环境'));

const img = planOptimization('随便写点什么', { task: 'image'});
assert.equal(img.category, 'image');
assert.equal(img.source, 'builtin');
});

test('规则分类：长尾品类走 dynamic，不预设槽位', () => {
const plan = planOptimization('帮我给宝宝起个小名，要好听顺口');
assert.equal(plan.source, 'dynamic');
assert.deepEqual(plan.slots, []);
});

test('模型档位查表：强模型极简、SD 系详细、未知标准', () => {
assert.equal(resolveModelTier('Midjourney v7'), 'minimal');
assert.equal(resolveModelTier('gpt-5'), 'minimal');
assert.equal(resolveModelTier('Stable Diffusion XL'), 'detailed');
assert.equal(resolveModelTier('comfyui'), 'detailed');
assert.equal(resolveModelTier(''), 'standard');
assert.equal(resolveModelTier('某个没见过的模型'), 'standard');
assert.ok(TIER_SLOT_BUDGET.minimal < TIER_SLOT_BUDGET.standard);
assert.ok(TIER_SLOT_BUDGET.standard < TIER_SLOT_BUDGET.detailed);
});

test('缓存模板：靠 keywords 命中复用，命中后不再走 dynamic', () => {
const templates = [{ category: '起名', slots: ['姓氏', '寓意', '读音'], keywords: ['起名', '小名']}];
assert.equal(matchCachedTemplate('想给孩子起名', templates)?.category, '起名');
assert.equal(matchCachedTemplate('写个脚本', templates), null);
const plan = planOptimization('帮我给宝宝起个小名', { templates});
assert.equal(plan.source, 'cache');
assert.equal(plan.category, '起名');
});

test('sanitizeTemplate：清洗超长与重复，拒绝残缺模板', () => {
const tpl = sanitizeTemplate({
category: ' 起名 ',
slots: ['姓氏', '姓氏', '寓意', '读音'],
keywords: ['起名', '起名', '取名'],
});
assert.deepEqual(tpl, { category: '起名', slots: ['姓氏', '寓意', '读音'], keywords: ['起名', '取名']});
assert.equal(sanitizeTemplate({ category: 'x', slots: ['a', 'b']}), null);
assert.equal(sanitizeTemplate({ category: '起名', slots: ['只有一项']}), null);
assert.equal(sanitizeTemplate(null), null);
});

test('upsertTemplate：同名替换置顶且不改入参', () => {
const before = [{ category: '起名', slots: ['姓氏', '寓意'], keywords: ['起名']}];
const after = upsertTemplate(before, { category: '起名', slots: ['姓氏', '生辰', '寓意'], keywords: ['起名']});
assert.equal(after.length, 1);
assert.deepEqual(after[0].slots, ['姓氏', '生辰', '寓意']);
assert.equal(before[0].slots.length, 2);
});

test('动态指令：dynamic 要求单次输出 + WHALE_META 回传；内置品类禁止 META', () => {
const dyn = buildDynamicDirective(planOptimization('帮我给宝宝起个小名'));
assert.match(dyn, /同一次回答内/);
assert.match(dyn, /WHALE_META/);

const builtin = buildDynamicDirective(planOptimization('帮我写个 python 脚本'));
assert.match(builtin, /检查清单/);
assert.match(builtin, /不要输出任何 WHALE_META/);
});

test('appendDynamicDirective 只追加 system，不动 userContent', () => {
const req = { system: 'SYS', userContent: 'USER'};
const out = appendDynamicDirective(req, planOptimization('帮我写个 python 脚本'));
assert.match(out.system, /^SYS\n\n/);
assert.equal(out.userContent, 'USER');
});

test('parseWhaleMeta：剥离尾行并解析模板，坏 JSON 只剥不崩', () => {
const raw = '优化正文\n<<<WHALE_META {"category":"起名","slots":["姓氏","寓意","读音"],"keywords":["起名","小名"]}>>>';
const { text, template} = parseWhaleMeta(raw);
assert.equal(text, '优化正文');
assert.equal(template.category, '起名');

const bad = parseWhaleMeta('正文\n<<<WHALE_META {not json}>>>');
assert.equal(bad.text, '正文');
assert.equal(bad.template, null);

const none = parseWhaleMeta('普通输出');
assert.equal(none.text, '普通输出');
assert.equal(none.template, null);
});
