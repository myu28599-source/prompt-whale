/**
 * 🐋 小鲸鱼提示词助手 prompt-whale —— 浏览器端。
 *
 * 加载形状对齐蓝本 dsh-prompt-optimizer v0.3.0：
 *   window.__ModuleLoader__.load({ id, factory(require) })；
 *   factory 内必须同时声明 module 与 exports（漏 exports 会让 web boot 崩）；
 *   ctx.slots.inject('conversation.input.dock', ...) 挂小鲸鱼按钮（order 25）；
 *   ctx.slots.inject('settings.section', ...) 挂设置面板。
 *
 * 输入框读写（app.asar 0.2.2-rc.1 源码实测）：
 *   主输入框是 Lexical contenteditable，不是 textarea。
 *   宿主通过 ctx.uiSession.provide 给 session-scoped slot 组件注入
 *   useInput（草稿 store）与 inputActions.setDraft（官方写入 API）。
 *   因此首选官方 API；不可用时依次降级到 Lexical editor.update、
 *   contenteditable 选区 + execCommand、textarea 原生 setter；
 *   全失败则保留「复制优化文本」手动粘贴路径，绝不吞掉用户输入。
 *
 * @module prompt-whale/client
 */
(() => {
  const PKG = 'prompt-whale';
  const DEFAULT_UI = { mode: 'dock', x: 0, y: 0, size: 20 };
  const SECTION_ID = PKG + '-settings';
  const API = '/prompt-whale';
  // v1.0 瘦身：GIF 改走后端 /asset 路由（assets/whale-idle.gif），不再整张 base64 内联；PNG 仍内联作加载失败兜底。
  const WHALE_PNG_B64 = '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';
  const GIF = API + '/asset/whale-idle.gif';
  const PNG = `data:image/png;base64,${WHALE_PNG_B64}`;

  if (!window.__ModuleLoader__ || typeof window.__ModuleLoader__.load !== 'function') return;

  window.__ModuleLoader__.load({
    id: PKG,
    factory: (require) => {
      const module = { exports: {} };
      const exports = module.exports;
      const React = require('react');
      const { useState, useEffect, useRef, useCallback } = React;
      const h = React.createElement;
      let ReactDOM = null;
      try { ReactDOM = require('react-dom'); } catch { /* 宿主没暴露就退回直接渲染 */ }

      const C = {
        text: 'var(--dsw-alias-label-primary, #1f2328)',
        text2: 'var(--dsw-alias-label-secondary, #656d76)',
        text3: 'var(--dsw-alias-label-tertiary, #8b949e)',
        bg1: 'var(--dsw-alias-bg-layer-1, #ffffff)',
        bg2: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.07))',
        bg3: 'var(--dsw-alias-bg-layer-3, rgba(127,127,127,0.13))',
        border: 'var(--dsw-alias-border-l1, rgba(127,127,127,0.28))',
        border2: 'var(--dsw-alias-border-l2, rgba(127,127,127,0.45))',
        accent: 'var(--dsw-alias-state-business-primary, #2f6feb)',
        ok: 'var(--dsw-alias-state-success-primary, #1a7f37)',
        err: 'var(--dsw-alias-state-error-primary, #cf222e)',
        warn: 'var(--dsw-alias-state-warning-primary, #9a6700)',
      };

      const s = {
        root: { color: C.text, fontSize: 13, lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 12 },
        card: { background: C.bg1, border: `1px solid ${C.border}`, borderRadius: 12, padding: '12px 14px' },
        title: { fontSize: 13, fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: 8 },
        hint: { fontSize: 12, color: C.text3, margin: '2px 0 8px' },
        row: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
        input: {
          flex: '1 1 220px', minWidth: 0, padding: '6px 10px', fontSize: 12.5,
          background: C.bg2, color: C.text, border: `1px solid ${C.border}`,
          borderRadius: 8, outline: 'none',
        },
        btn: {
          padding: '6px 14px', fontSize: 12.5, cursor: 'pointer', borderRadius: 8,
          background: C.bg3, color: C.text, border: `1px solid ${C.border2}`,
        },
        btnAccent: {
          padding: '6px 14px', fontSize: 12.5, cursor: 'pointer', borderRadius: 8,
          background: C.accent, color: '#fff', border: '1px solid transparent',
        },
        btnGhost: {
          padding: '4px 10px', fontSize: 12, cursor: 'pointer', borderRadius: 6,
          background: 'transparent', color: C.text2, border: `1px solid ${C.border}`,
        },
        textarea: {
          width: '100%', boxSizing: 'border-box', padding: '10px', fontSize: 12.5,
          lineHeight: 1.6, background: C.bg2, color: C.text,
          border: `1px solid ${C.border}`, borderRadius: 8, outline: 'none', resize: 'vertical',
        },
        error: { fontSize: 12, color: C.err, whiteSpace: 'pre-wrap' },
        okMsg: { fontSize: 12, color: C.ok },
        mono: { fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace', fontSize: 11.5, color: C.text2 },
        pill: {
          display: 'inline-block', padding: '1px 8px', fontSize: 11, borderRadius: 999,
          color: C.text2, border: `1px solid ${C.border}`, background: C.bg2, whiteSpace: 'nowrap',
        },
      };

      // ── 后端通讯 ────────────────────────────────────────────────────────────
      function get(pathname) {
        return fetch(API + pathname, { headers: { accept: 'application/json' } })
          .then((r) => r.json().catch(() => null));
      }
      function post(pathname, body, options) {
        return fetch(API + pathname, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify(body || {}),
          signal: options?.signal,
        }).then(async (r) => {
          const data = await r.json().catch(() => null);
          if (!r.ok && !data) throw new Error(`HTTP ${r.status}`);
          return data;
        });
      }

      // ── 输入框读写：官方 API 优先，四级降级 ─────────────────────────────────
      function findComposerElement() {
        const seat = document.querySelector('[data-composer-seat]')
          || document.querySelector('[data-conversation-region="composer"]');
        const scope = seat || document;
        return scope.querySelector('[contenteditable="true"]')
          || document.querySelector('[contenteditable="true"]')
          || null;
      }

      function readDomDraft() {
        const el = findComposerElement();
        if (el) {
          let text = (el.innerText || el.textContent || '').replace(/[\u200b\ufeff]/g, '').replace(/\r/g, '');
          const placeholder = el.getAttribute('data-placeholder') || el.getAttribute('aria-placeholder') || '';
          if (placeholder && text.trim() === placeholder.trim()) text = '';
          return text.replace(/\n+$/, '');
        }
        const ta = document.querySelector('textarea');
        return ta ? String(ta.value || '') : '';
      }

      function replaceRange(el, text) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const selection = window.getSelection();
        if (!selection) return false;
        selection.removeAllRanges();
        selection.addRange(range);
        return true;
      }

      function writeComposerDraft(props, text) {
        // 1) 宿主正式 API：ctx.uiSession.provide → props.inputActions.setDraft
        try {
          const actions = props?.inputActions;
          if (actions && typeof actions.setDraft === 'function') {
            actions.setDraft(text);
            return { ok: true, via: 'inputActions.setDraft' };
          }
        } catch (error) { /* 继续降级 */ }

        const el = findComposerElement();

        // 2) Lexical editor.update（若模块加载器能解析 lexical）
        if (el && el.__lexicalEditor) {
          let lexical = null;
          try { lexical = require('lexical'); } catch { /* 不可解析 */ }
          if (lexical && lexical.$getRoot && lexical.$createParagraphNode && lexical.$createTextNode) {
            try {
              el.__lexicalEditor.update(() => {
                const root = lexical.$getRoot();
                root.clear();
                for (const line of String(text).split('\n')) {
                  const paragraph = lexical.$createParagraphNode();
                  if (line) paragraph.append(lexical.$createTextNode(line));
                  root.append(paragraph);
                }
              });
              return { ok: true, via: 'lexical.editor.update' };
            } catch { /* 继续降级 */ }
          }
        }

        // 3) contenteditable 选区 + execCommand('insertText')
        if (el && typeof document.execCommand === 'function') {
          try {
            el.focus();
            if (replaceRange(el, text)) {
              const ok = document.execCommand('insertText', false, text);
              const after = readDomDraft();
              if (ok && after.slice(0, 40).replace(/\s/g, '') === String(text).slice(0, 40).replace(/\s/g, '')) {
                return { ok: true, via: 'execCommand.insertText' };
              }
            }
          } catch { /* 继续降级 */ }
        }

        // 4) 普通 textarea（受控组件标准写法）
        const ta = document.querySelector('textarea');
        if (ta) {
          try {
            const proto = ta.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
            if (setter) setter.call(ta, text); else ta.value = text;
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            ta.dispatchEvent(new Event('change', { bubbles: true }));
            return { ok: true, via: 'textarea native setter' };
          } catch { /* 落到失败 */ }
        }
        return { ok: false, reason: '未找到可用的写入通道（inputActions / Lexical / contenteditable / textarea 均不可用）' };
      }

      // ── 主实例仲裁：同一页面只渲染一个按钮 + 一个浮层 ───────────────────────
      const instances = [];
      let primary = null;

      function WhaleAvatar(props) {
        const [src, setSrc] = useState(GIF);
        return h('img', {
          src,
          alt: '小鲸鱼娘',
          width: props?.size || 20,
          height: props?.size || 20,
          draggable: false,
          onError: () => { if (src !== PNG) setSrc(PNG); },
          style: {
            width: props?.size || 20, height: props?.size || 20,
            objectFit: 'contain', borderRadius: 6, flex: '0 0 auto', display: 'block',
          },
        });
      }

      // dock 按钮与设置面板是两个独立挂载的组件，用模块内共享状态同步外观。
      const sharedUi = { ...DEFAULT_UI };
      const uiListeners = new Set();
      function broadcastUi() {
        for (const listener of uiListeners) {
          try { listener({ ...sharedUi }); } catch { /* 已卸载 */ }
        }
      }
      function updateSharedUi(patch) {
        Object.assign(sharedUi, patch);
        broadcastUi();
        void post('/ui', { ...sharedUi }).catch(() => null);
      }
      // 滚轮会连发，合并 320ms 内的落盘，避免每滚一下打一次后端。
      let wheelSaveTimer = null;
      function updateSharedUiThrottled(patch) {
        Object.assign(sharedUi, patch);
        broadcastUi();
        if (wheelSaveTimer) clearTimeout(wheelSaveTimer);
        wheelSaveTimer = setTimeout(() => {
          wheelSaveTimer = null;
          void post('/ui', { ...sharedUi }).catch(() => null);
        }, 320);
      }

      /** 设置页侧栏图标：宿主按 only: row.id 匹配，id 必须等于 section id。 */
      function SectionIcon(props) {
        return h(WhaleAvatar, { size: props?.size || 16 });
      }

      function OptimizerCard(props) {
        const { result, edited, setEdited, loading, error, onReplace, onCancel, onAbort, onCopy, replacing, isImageTask, onImageChange } = props;
        const meta = result?.meta || {};
        const recs = result?.recommendationsParsed || [];
        const card = h('div', {
          style: {
            position: 'fixed', bottom: '120px', right: '28px', width: 'min(560px, calc(100vw - 40px))',
            maxHeight: 'min(76vh, 720px)', overflow: 'auto', zIndex: 2147483000,
            background: C.bg1, color: C.text, border: `1px solid ${C.border2}`,
            borderRadius: 14, boxShadow: '0 12px 40px rgba(0,0,0,0.22)',
            padding: '14px', boxSizing: 'border-box',
            fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif', fontSize: 13,
          },
          onMouseDown: (e) => e.stopPropagation(),
        },
          h('div', { style: { ...s.row, marginBottom: 10 } },
            h(WhaleAvatar, { size: 28 }),
            h('div', { style: { fontWeight: 600, fontSize: 14 } }, '小鲸鱼提示词助手 · 模型优化建议'),
            h('span', { style: { flex: 1 } }),
            meta.providerLabel ? h('span', { style: s.pill }, `${meta.providerLabel} / ${meta.model || ''}`) : null,
            h('button', { type: 'button', style: s.btnGhost, onClick: onCancel, title: '关闭' }, '✕'),
          ),
          loading
            ? h('div', { style: { ...s.hint, padding: '24px 0', textAlign: 'center' } },
                h('div', null, '🐋 小鲸鱼正在润色，稍等一下…'),
                h('button', { type: 'button', style: { ...s.btn, marginTop: 10 }, onClick: onAbort }, '取消本次优化'))
            : null,
          error ? h('div', { style: { ...s.error, marginBottom: 8 } }, `优化失败：${error}`) : null,
          h('label', {
            style: {
              display: 'flex', gap: 8, alignItems: 'center', fontSize: 12,
              color: C.text2, margin: '4px 0 8px', userSelect: 'none',
            },
          },
            h('input', {
              type: 'checkbox', checked: !!isImageTask,
              disabled: loading,
              onChange: (e) => { if (onImageChange) onImageChange(e.target.checked); },
            }),
            '🎨 这是生图提示词（勾上后按设置页「生图模式」决定补画风 / 跟随原意；切换会重新优化）',
          ),
          h('textarea', {
            rows: 10,
            value: edited,
            onChange: (e) => setEdited(e.target.value),
            placeholder: loading ? '正在生成…' : '优化后的提示词会出现在这里，可直接编辑',
            style: s.textarea,
            spellCheck: false,
          }),
          recs.length
            ? h('div', { style: { ...s.card, marginTop: 10, padding: '10px 12px' } },
                h('div', { style: { fontWeight: 600, marginBottom: 6 } }, '💡 推荐插件'),
                ...recs.map((r, i) => h('div', {
                  key: i,
                  style: { ...s.hint, margin: '4px 0', display: 'flex', gap: 6, alignItems: 'baseline' },
                },
                  h('span', { style: { color: C.accent, fontWeight: 600 } }, r.name || r.text),
                  r.ownerRepo ? h('span', { style: s.mono }, `（${r.ownerRepo}）`) : null,
                  r.reason ? h('span', null, `— ${r.reason}`) : null,
                )),
              )
            : null,
          h('div', { style: { ...s.row, marginTop: 12 } },
            h('button', {
              type: 'button', style: s.btnAccent, disabled: loading || replacing || !edited,
              onClick: onReplace,
            }, replacing ? '写入中…' : '替换'),
            h('button', { type: 'button', style: s.btn, onClick: onCancel }, '取消'),
            h('button', { type: 'button', style: s.btnGhost, onClick: onCopy, disabled: !edited }, '复制优化文本'),
            h('span', { style: { flex: 1 } }),
            h('span', { style: s.mono },
              meta.totalMs !== undefined
                ? (meta.contextMode === 'lean'
                  ? `${meta.totalMs}ms · 精简上下文（跳过工具/插件检索，省约 ${Math.round((meta.contextSavedChars || 0) / 1000)}K 字）`
                  : `${meta.totalMs}ms · 工具 ${meta.toolsCount}/${meta.toolsTotal ?? meta.toolsCount}${meta.toolsExplicit ? `（点名 ${meta.toolsExplicit}）` : ''} · ${meta.catalogStyle === '分类聚合' ? `分类 ${meta.recsShown ?? 0} 组` : `插件 ${meta.recsShown ?? meta.recsCount ?? 0} 条`} · 上下文 ${Math.round((meta.promptChars || 0) / 1000)}K 字`)
                : '未配置 Key 时请先到设置页填写'),
          ),
        );
        if (ReactDOM && typeof ReactDOM.createPortal === 'function' && typeof document !== 'undefined') {
          return ReactDOM.createPortal(card, document.body);
        }
        return card;
      }

      /** 轻量本地预判：草稿像不像生图提示词（命中「动词+图片类名词」或显式画风词）。零 API 调用。 */
      function detectImageIntent(text) {
        const t = String(text || '').toLowerCase();
        return /(?:生成|画|出|做|绘制|渲染|设计|制作|来一|给我一|帮我写|写).{0,16}(?:图片|图|插画|海报|头像|壁纸|照片|画面|图像|贴纸|表情|封面)|(?:画风|构图|镜头|光影|色调|特写|质感|二次元|动漫|写实|水彩|像素画|风格)/.test(t);
      }

      function WhaleDock(props) {
        const [isPrimary, setIsPrimary] = useState(false);
        const selfRef = useRef(null);
        if (!selfRef.current) selfRef.current = { promote: () => setIsPrimary(true) };
        useEffect(() => {
          const self = selfRef.current;
          instances.push(self);
          if (!primary) { primary = self; setIsPrimary(true); }
          return () => {
            const i = instances.indexOf(self);
            if (i >= 0) instances.splice(i, 1);
            if (primary === self) {
              primary = instances[0] || null;
              if (primary) primary.promote();
            }
          };
        }, []);

        // 宿主注入的 useInput 是草稿 store hook；在组件顶层按规则调用。
        let hookDraft = null;
        try {
          if (typeof props.useInput === 'function') hookDraft = props.useInput((state) => state?.draft ?? '');
        } catch { hookDraft = null; }

        const [open, setOpen] = useState(false);
        const [loading, setLoading] = useState(false);
        const [replacing, setReplacing] = useState(false);
        const [result, setResult] = useState(null);
        const [edited, setEdited] = useState('');
        const [error, setError] = useState('');
        const [msg, setMsg] = useState('');
        // 生图意图：用户勾选「🎨 这是生图提示词」时为真，后端才会按「生图模式」加风格指令。
        const [isImageTask, setIsImageTask] = useState(false);

        // ── 按钮外观：拖拽摆放 + 缩放（持久化）─────────────────────────────
        const [ui, setUi] = useState({ ...sharedUi });
        const uiRef = useRef(ui);
        const dragRef = useRef(null);
        const suppressClickRef = useRef(false);
        const clickTimerRef = useRef(null);
        const optimizeAbortRef = useRef(null);
        useEffect(() => {
          uiListeners.add(setUi);
          return () => { uiListeners.delete(setUi); };
        }, []);
        useEffect(() => { uiRef.current = ui; }, [ui]);

        useEffect(() => {
          const onMove = (event) => {
            const drag = dragRef.current;
            if (!drag) return;
            const dx = event.clientX - drag.startX;
            const dy = event.clientY - drag.startY;
            if (!drag.moved && Math.hypot(dx, dy) < 4) return; // 区分点击与拖动
            drag.moved = true;
            let next;
            if (drag.kind === 'move') {
              const x = Math.max(0, Math.min(window.innerWidth - drag.w, drag.originX + dx));
              const y = Math.max(0, Math.min(window.innerHeight - drag.h, drag.originY + dy));
              next = { ...uiRef.current, mode: 'float', x, y };
            } else {
              const size = Math.max(16, Math.min(96, Math.round(drag.originSize + Math.max(dx, dy))));
              next = { ...uiRef.current, size };
            }
            drag.final = next;
            uiRef.current = next;
            setUi(next);
          };
          const onUp = () => {
            const drag = dragRef.current;
            if (!drag) return;
            dragRef.current = null;
            if (!drag.moved) return;
            suppressClickRef.current = true;
            // pointerup 落在别处时浏览器可能不发 click，定时清掉标志，避免吞掉下一次点击。
            setTimeout(() => { suppressClickRef.current = false; }, 350);
            updateSharedUi(drag.final || uiRef.current);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          return () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          };
        }, []);

        // 首次挂载上报结构诊断（不含草稿正文），便于实测宿主注入了哪些 props。
        useEffect(() => {
          const el = findComposerElement();
          void post('/diag', {
            propsKeys: Object.keys(props || {}),
            hasUseInput: typeof props.useInput === 'function',
            hasInputActions: !!props.inputActions,
            inputActionKeys: props.inputActions ? Object.keys(props.inputActions) : [],
            hasSessionId: typeof props.sessionId === 'string',
            hookDraftType: typeof hookDraft,
            composerFound: !!el,
            composerTag: el?.tagName || '',
            hasLexicalEditor: !!el?.__lexicalEditor,
            dockedAt: Date.now(),
          }).catch(() => null);
        }, []); // eslint-disable-line react-hooks/exhaustive-deps

        const currentDraft = useCallback(() => {
          const fromHook = typeof hookDraft === 'string' ? hookDraft : '';
          return fromHook.trim() ? fromHook : readDomDraft();
        }, [hookDraft]);

        const runOptimize = useCallback(async (taskOverride) => {
          const draft = currentDraft();
          setOpen(true);
          setMsg('');
          if (!draft.trim()) {
            setResult(null); setEdited(''); setError('输入框里还没有内容，先写点什么再点小鲸鱼');
            return;
          }
          // 没显式覆盖时，按草稿关键词预判是否生图（用户可在浮层里改勾选）；
          // 显式覆盖（浮层里勾选/取消）时直接信任用户选择，不回退到预判。
          const task = taskOverride !== undefined ? taskOverride : (isImageTask ? 'image' : 'general');
          if (taskOverride === undefined) setIsImageTask(detectImageIntent(draft));
          setLoading(true); setError(''); setResult(null); setEdited('');
          if (optimizeAbortRef.current) optimizeAbortRef.current.abort();
          const controller = new AbortController();
          optimizeAbortRef.current = controller;
          try {
            const data = await post('/optimize', { text: draft, task }, { signal: controller.signal });
            if (!data || !data.ok) {
              setError(data?.error || '请求失败（后端未返回可读结果）');
            } else {
              setResult(data);
              setEdited(data.optimized || '');
            }
          } catch (e) {
            if (e?.name === 'AbortError') setError('已取消本次优化，草稿没有改动');
            else setError(`请求失败：${String(e?.message || e)}`);
          } finally {
            if (optimizeAbortRef.current === controller) { optimizeAbortRef.current = null; setLoading(false); }
          }
        }, [currentDraft, isImageTask]);

        const onAbortOptimize = useCallback(() => {
          if (optimizeAbortRef.current) optimizeAbortRef.current.abort();
        }, []);

        const onReplace = useCallback(async () => {
          setReplacing(true); setMsg('');
          const outcome = writeComposerDraft(props, edited);
          if (outcome.ok) {
            void post('/stat', { action: 'replaced' }).catch(() => null);
            setOpen(false);
          } else {
            setMsg(`自动写入失败（${outcome.reason}）。优化文本已保留在上面，点「复制优化文本」手动粘贴即可。`);
            setError('');
          }
          setReplacing(false);
        }, [edited, props]);

        const onCancel = useCallback(() => {
          void post('/stat', { action: 'cancelled' }).catch(() => null);
          setOpen(false);
        }, []);

        const onCopy = useCallback(async () => {
          try {
            await navigator.clipboard.writeText(edited);
            setMsg('已复制到剪贴板');
          } catch {
            setMsg('复制失败，请手动选中文本框里的内容复制');
          }
        }, [edited]);

        if (!isPrimary) return null;

        const float = ui.mode === 'float';
        const avatarSize = Math.max(16, Math.min(96, Number(ui.size) || 20));
        const button = h('button', {
          type: 'button',
          onClick: (event) => {
            if (suppressClickRef.current) { suppressClickRef.current = false; return; }
            if (event.detail > 1) return;
            // 延迟 220ms：双击复位时取消这次单击，避免复位顺带发一次润色请求。
            if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
            clickTimerRef.current = setTimeout(() => {
              clickTimerRef.current = null;
              void runOptimize();
            }, 220);
          },
          onDoubleClick: (event) => {
            event.preventDefault();
            if (clickTimerRef.current) { clearTimeout(clickTimerRef.current); clickTimerRef.current = null; }
            updateSharedUi({ ...DEFAULT_UI });
            uiRef.current = { ...DEFAULT_UI };
            setUi({ ...DEFAULT_UI });
          },
          onPointerDown: (event) => {
            if (event.button !== 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            dragRef.current = {
              kind: 'move', startX: event.clientX, startY: event.clientY,
              originX: float ? ui.x : rect.left,
              originY: float ? ui.y : rect.top,
              w: rect.width, h: rect.height,
              originSize: avatarSize, moved: false,
            };
          },
          onWheel: (event) => {
            if (!float) return;
            event.preventDefault();
            const step = event.deltaY > 0 ? -3 : 3;
            const nextSize = Math.max(16, Math.min(96, avatarSize + step));
            if (nextSize === avatarSize) return;
            updateSharedUiThrottled({ size: nextSize });
          },
          title: '🐋 小鲸鱼提示词助手：点击润色；按住拖动可自由摆放；滚轮缩放；双击复位',
          style: {
            display: 'inline-flex', alignItems: 'center', gap: 4,
            boxSizing: 'border-box', padding: '2px 9px 2px 4px',
            borderRadius: 999,
            // 苹果式液态玻璃：主题色 42% + 透明，背后内容高斯模糊 + 轻微饱和增强。
            // 不支持 color-mix 时回退到中性半透明底色（backgroundColor 先声明）。
            backgroundColor: 'rgba(127,127,127,0.16)',
            background: 'color-mix(in srgb, var(--dsw-alias-bg-layer-1, #ffffff) 42%, transparent)',
            backdropFilter: 'blur(20px) saturate(180%)',
            WebkitBackdropFilter: 'blur(20px) saturate(180%)',
            border: '1px solid rgba(255,255,255,0.30)',
            boxShadow: '0 8px 28px rgba(0,0,0,0.16), inset 0 1px 0 rgba(255,255,255,0.30)',
            color: C.text,
            fontSize: Math.max(11, Math.min(18, Math.round(avatarSize * 0.6))),
            lineHeight: 1.5, cursor: float ? 'grab' : 'pointer',
            userSelect: 'none', whiteSpace: 'nowrap', touchAction: 'none',
            fontFamily: 'system-ui, sans-serif',
          },
        }, h(WhaleAvatar, { size: avatarSize }), '润色');

        // 缩放改由「按钮上滚轮 + 设置页滑块」完成，不再画蓝色手柄方块。
        const dockButton = h('div', {
          style: float
            ? { position: 'fixed', left: ui.x, top: ui.y, zIndex: 2147482000, display: 'inline-flex', margin: 0 }
            : { display: 'inline-flex', alignSelf: 'center', flex: '0 0 auto', position: 'relative', margin: '0 4px' },
        }, button);

        const placedButton = float && ReactDOM && typeof ReactDOM.createPortal === 'function'
          ? ReactDOM.createPortal(dockButton, document.body)
          : dockButton;

        return h(React.Fragment, null,
          placedButton,
          msg ? h('span', { style: { ...s.mono, maxWidth: 260, overflow: 'hidden' } }, msg) : null,
          open ? h(OptimizerCard, {
            result, edited, setEdited, loading, error,
            onReplace, onCancel, onAbort: onAbortOptimize, onCopy, replacing,
            isImageTask, onImageChange: (val) => { setIsImageTask(val); void runOptimize(val); },
          }) : null,
        );
      }

      // ── 设置面板 ────────────────────────────────────────────────────────────
      function SettingsPanel() {
        const [data, setData] = useState(null);
        const [form, setForm] = useState(null);
        const [keyInput, setKeyInput] = useState('');
        const [msg, setMsg] = useState('');
        const [testText, setTestText] = useState('帮我生成一个小鲸鱼娘吃米饭的图片');
        const [testOut, setTestOut] = useState('');
        const [uiPrefs, setUiPrefs] = useState({ ...sharedUi });
        useEffect(() => {
          uiListeners.add(setUiPrefs);
          return () => { uiListeners.delete(setUiPrefs); };
        }, []);

        const refresh = useCallback(async () => {
          const d = await get('/state').catch(() => null);
          if (d && d.ok) {
            setData(d);
            setForm({
              provider: d.config.provider,
              models: { ...d.config.models },
              baseURLs: { ...d.config.baseURLs },
              timeoutMs: d.config.timeoutMs,
              temperature: d.config.temperature,
              hy4Think: d.config.hy4Think === true,
              catalogPolicy: d.config.catalogPolicy || 'auto',
              catalogMode: d.config.catalogMode || 'flat',
              imageMode: d.config.imageMode || 'auto-style',
              targetModel: d.config.targetModel || '',
              blacklist: (d.config.blacklist || []).join('\n'),
            });
          } else setMsg('无法连接插件后端');
        }, []);
        useEffect(() => { void refresh(); }, [refresh]);

        const providerMeta = (data?.providers || []).find((p) => p.id === (form?.provider || 'agnes'));
        const field = (label, control) => h('div', { style: { margin: '8px 0' } },
          h('label', { style: { display: 'block', fontSize: 12, opacity: 0.72, marginBottom: 4 } }, label),
          control);

        // override: 复选框等「联动自动保存」场景传入的局部覆盖，会和当前草稿一起提交。
        const saveConfig = useCallback(async (override) => {
          if (!form) return;
          const source = override ? { ...form, ...override } : form;
          setMsg('保存中…');
          const patch = {
            provider: source.provider,
            models: source.models,
            baseURLs: source.baseURLs,
            timeoutMs: Number(source.timeoutMs),
            temperature: Number(source.temperature),
            hy4Think: !!source.hy4Think,
            catalogPolicy: source.catalogPolicy || 'auto',
            catalogMode: source.catalogMode || 'flat',
            imageMode: source.imageMode || 'auto-style',
            targetModel: String(source.targetModel || '').trim(),
            blacklist: String(source.blacklist || '').split('\n').map((x) => x.trim()).filter(Boolean),
          };
          const d = await post('/config', patch).catch((e) => ({ ok: false, error: String(e?.message || e) }));
          if (d?.ok) { setMsg('已保存'); await refresh(); }
          else setMsg(`保存失败：${d?.error || '未知错误'}`);
        }, [form, refresh]);

        const saveKey = useCallback(async () => {
          setMsg('保存中…');
          const d = await post('/keys', { provider: form.provider, key: keyInput.trim() }).catch((e) => ({ ok: false, error: String(e) }));
          if (d?.ok) { setKeyInput(''); setMsg('API Key 已保存（重启后仍在）'); await refresh(); }
          else setMsg(`Key 保存失败：${d?.error || '未知错误'}`);
        }, [form, keyInput, refresh]);

        const runTest = useCallback(async () => {
          setTestOut('运行中…（真实消耗所选后端额度）');
          const d = await post('/optimize', { text: testText }).catch((e) => ({ ok: false, error: String(e?.message || e) }));
          const failure = String(d?.error || '未知错误');
          setTestOut(d?.ok
            ? `${d.optimized}${d.recommendations ? `\n\n---\n${d.recommendations}` : ''}`
            : `失败：${failure}${failure.includes('超时') ? '\n\n提示：改完超时要点「保存配置」才生效；混元 Hy4 处理长 SYSTEM + 工具/推荐清单较慢，建议 60000ms 以上。' : ''}`);
        }, [testText]);

        // 面板里的输入是本地草稿，必须点「保存配置」才会写到后端。
        // 超时报错里的毫秒数来自后端，所以未保存时会出现「面板 40000 / 报错 30000」。
        const dirty = !!form && !!data && (
          form.provider !== data.config.provider ||
          Number(form.timeoutMs) !== data.config.timeoutMs ||
          Number(form.temperature) !== data.config.temperature ||
          !!form.hy4Think !== !!data.config.hy4Think ||
          form.catalogPolicy !== (data.config.catalogPolicy || 'auto') ||
          form.catalogMode !== (data.config.catalogMode || 'flat') ||
          form.imageMode !== (data.config.imageMode || 'auto-style') ||
          String(form.targetModel || '') !== (data.config.targetModel || '') ||
          String(form.blacklist || '') !== (data.config.blacklist || []).join('\n') ||
          JSON.stringify(form.models || {}) !== JSON.stringify(data.config.models || {}) ||
          JSON.stringify(form.baseURLs || {}) !== JSON.stringify(data.config.baseURLs || {})
        );

        if (!form || !data) return h('div', { style: { padding: 12 } }, '加载中…');

        return h('div', { style: s.root },
          h('div', { style: s.card },
            h('div', { style: s.title }, h(WhaleAvatar, { size: 24 }), '小鲸鱼提示词助手'),
            h('p', { style: s.hint }, '把主输入框里「尚未发送」的草稿润色成自包含、可执行的高质量提示词，并推荐还没安装的 dsh 插件。用法：输入框写好草稿 → 点旁边的小鲸鱼娘「润色」→ 浮层里编辑后选「替换」或「取消」。默认 Agnes 免费档，可切混元 Hy4 / DeepSeek / 自定义（填任意 OpenAI 兼容地址与模型名）。'),

            field('后端 Provider', h('select', {
              value: form.provider,
              onChange: async (e) => {
                const provider = e.target.value;
                setForm({ ...form, provider });
                await post('/config', { provider }).catch(() => null);
                await refresh();
              },
              style: s.input,
            }, (data.providers || []).map((p) => h('option', { key: p.id, value: p.id }, p.label)))),
            h('p', { style: { ...s.hint, marginTop: -4 } },
              `API 地址：${providerMeta?.baseURL || '—'} · 模型：${providerMeta?.model || '—'} · ${providerMeta?.keyHint || ''}`),

            field(`${providerMeta?.label || '当前后端'} API Key`, h('div', { style: s.row },
              h('input', {
                type: 'password', value: keyInput,
                placeholder: providerMeta?.hasKey ? '已保存（留空提交可清除）' : `未设置，或设环境变量 ${providerMeta?.envKey || ''}`,
                onChange: (e) => setKeyInput(e.target.value),
                style: s.input, autoComplete: 'off',
              }),
              h('button', { type: 'button', style: s.btn, onClick: saveKey }, '保存 Key'),
              providerMeta?.hasKey ? h('span', { style: s.pill }, '已配置') : h('span', { style: { ...s.pill, color: C.warn } }, '未配置'),
            )),

            field('模型名（可改）', h('input', {
              type: 'text', value: form.models[form.provider] ?? providerMeta?.defaultModel ?? '',
              onChange: (e) => setForm({ ...form, models: { ...form.models, [form.provider]: e.target.value } }),
              style: s.input,
            })),
            field('API 地址（可改，填到 /v1 为止）', h('input', {
              type: 'text', value: form.baseURLs[form.provider] ?? providerMeta?.baseURL ?? '',
              onChange: (e) => setForm({ ...form, baseURLs: { ...form.baseURLs, [form.provider]: e.target.value } }),
              style: s.input,
            })),
            h('div', { style: s.row },
              h('div', { style: { flex: '1 1 160px' } },
                h('label', { style: { display: 'block', fontSize: 12, opacity: 0.72 } }, '超时 ms (3000–120000)'),
                h('input', {
                  type: 'number', min: 3000, max: 120000, step: 1000, value: form.timeoutMs,
                  onChange: (e) => setForm({ ...form, timeoutMs: e.target.value }), style: { ...s.input, width: '100%' },
                }),
              ),
              h('div', { style: { flex: '1 1 160px' } },
                h('label', { style: { display: 'block', fontSize: 12, opacity: 0.72 } }, 'temperature (0–1)'),
                h('input', {
                  type: 'number', min: 0, max: 1, step: 0.1, value: form.temperature,
                  onChange: (e) => setForm({ ...form, temperature: e.target.value }), style: { ...s.input, width: '100%' },
                }),
              ),
            ),
            field('混元 Hy4 选项', h('label', {
              style: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 },
            },
              h('input', {
                type: 'checkbox', checked: !!form.hy4Think,
                onChange: (e) => {
                  const enabled = e.target.checked;
                  // 思考链极长 → 直接顶到面板上限 120000ms；关掉则回到快速档 60000ms。
                  const override = { hy4Think: enabled, timeoutMs: enabled ? 120000 : 60000 };
                  setForm({ ...form, ...override });
                  void saveConfig(override); // 自动保存，避免「改了没点保存」
                },
              }),
              '启用深度思考（勾选自动把超时调到 120000ms 并立即保存；取消恢复 60000ms。思考链仍可能超过 120s）',
            )),
            field('工具 / 插件清单策略（决定要不要查市场索引）', h('div', null,
              h('select', {
                value: form.catalogPolicy,
                onChange: (e) => {
                  const catalogPolicy = e.target.value;
                  setForm({ ...form, catalogPolicy });
                  void saveConfig({ catalogPolicy }); // 切换即保存，避免「改了没点保存」
                },
                style: s.input,
              },
                h('option', { key: 'auto', value: 'auto' }, '自动判断（推荐）：纯文本 / 生图草稿不发清单'),
                h('option', { key: 'always', value: 'always' }, '总是附带：每轮都带工具清单 + 插件推荐'),
                h('option', { key: 'never', value: 'never' }, '从不附带：永远只发精简请求'),
              ),
              h('p', { style: { ...s.hint, margin: '6px 0 0' } },
                '自动模式用本地关键词判断，零 API 调用、零额外 token：命中插件 / 工具 / MCP / GitHub / 命令 / 联网等词才去读清单；生图、改写、问答、问候一律跳过，省上万字符上下文和推荐小节。切换即自动保存。'),
            )),
            field('插件清单呈现方式（决定推荐清单长什么样）', h('div', null,
              h('select', {
                value: form.catalogMode,
                onChange: (e) => {
                  const catalogMode = e.target.value;
                  setForm({ ...form, catalogMode });
                  void saveConfig({ catalogMode }); // 切换即保存，避免「改了没点保存」
                },
                style: s.input,
              },
                h('option', { key: 'flat', value: 'flat' }, '扁平列表（默认）：逐条列出具体插件'),
                h('option', { key: 'aggregated', value: 'aggregated' }, '分类聚合：按种类给摘要 + 少量样例'),
              ),
              h('p', { style: { ...s.hint, margin: '6px 0 0' } },
                '两种模式只改「推荐清单」的写法，不影响是否查市场索引（上面那个策略管查不查）。'),
              h('ul', { style: { ...s.hint, margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.6 } },
                h('li', null, '扁平列表：把候选插件一条条列成「名字(仓库) — 简短描述」，预算内约 40 条。想看具体有哪些插件、要精确推荐时用它。'),
                h('li', null, '分类聚合：按市场分类先给「【图像】128 个：a、b、c 等」这类分类摘要再附少量样例。同等字数能覆盖全部分类（约 4704 个插件 / 20 类），模型先知道「有哪些种类」，更省 token，适合「帮我找能做 X 的插件」这种泛需求。'),
              ),
              h('p', { style: { ...s.hint, margin: '6px 0 0' } },
                '切换后下一次润色即生效，无需清缓存。'),
            )),
            field('生图模式（决定生图提示词要不要补画风）', h('div', null,
              h('select', {
                value: form.imageMode,
                onChange: (e) => {
                  const imageMode = e.target.value;
                  setForm({ ...form, imageMode });
                  void saveConfig({ imageMode }); // 切换即保存，避免「改了没点保存」
                },
                style: s.input,
              },
                h('option', { key: 'auto-style', value: 'auto-style' }, '自动补风格（默认）：没指定画风时，优化器主动补最契合的画风锚点'),
                h('option', { key: 'follow-intent', value: 'follow-intent' }, '跟随原意：绝不替你加任何画风词，只在语义层面澄清补全'),
              ),
              h('p', { style: { ...s.hint, margin: '6px 0 0' } },
                '本开关只在你把浮层里的「🎨 这是生图提示词」勾上时才生效（勾上时插件才认定当前草稿是生图场景）。'),
              h('ul', { style: { ...s.hint, margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.6 } },
                h('li', null, '自动补风格：沿用此前默认行为——优化器（如 Agnes）会主动补「二次元动漫 + 萌系」等画风锚点，成图细节与可爱度拉满，但可能和你想要的写实不符。'),
                h('li', null, '跟随原意：优化器只补全主体 / 服装 / 构图 / 光影等语义，绝不替你做风格决策，适合你本就要写实、却被默认补成二次元的场景。'),
              ),
              h('p', { style: { ...s.hint, margin: '6px 0 0' } },
                '切换即自动保存，下次润色生效。'),
            )),
            field('目标模型（优化好的提示词准备拿去哪个模型用，可留空）', h('div', null,
              h('input', {
                type: 'text', value: form.targetModel || '', placeholder: '如 Midjourney / Stable Diffusion / GPT-5 / DeepSeek',
                onChange: (e) => setForm({ ...form, targetModel: e.target.value }), style: { ...s.input, width: '100%' },
              }),
              h('p', { style: { ...s.hint, margin: '6px 0 0' } },
                '动态品类适配：强模型自动走极简档（少干预、只补关键缺失），SD 类标签模型走详细档，留空按标准档。品类靠本地规则 + 缓存模板判断，长尾新品类由模型在同一次优化里顺带生成模板并缓存，不额外多调一次模型。改完点「保存配置」生效。'),
            )),
            field('工具黑名单（每行一个正则）', h('textarea', {
              rows: 2, value: form.blacklist,
              onChange: (e) => setForm({ ...form, blacklist: e.target.value }),
              style: { ...s.textarea, fontFamily: 'monospace', fontSize: 12 },
            })),
            h('div', { style: s.row },
              h('button', { type: 'button', style: dirty ? s.btnAccent : s.btn, onClick: saveConfig }, dirty ? '保存配置 ●' : '保存配置'),
              h('button', {
                type: 'button', style: s.btnGhost,
                onClick: async () => {
                  const d = await post('/cache/clear', {}).catch(() => null);
                  setMsg(d?.ok ? '插件市场缓存已清除' : '清除失败');
                  await refresh();
                },
              }, data.cachePresent ? '清除插件缓存（已缓存）' : '清除插件缓存'),
              dirty ? h('span', { style: { ...s.error, fontSize: 12 } }, '有未保存改动：点「保存配置」后才会生效（报错里的超时值来自后端）') : null,
            ),
          ),

          h('div', { style: s.card },
            h('div', { style: s.title }, '自测'),
            h('p', { style: s.hint }, '不读输入框，直接把下面这段文本送进所选后端，验证 Key / 模型 / 网络是否通。'),
            h('textarea', {
              rows: 2, value: testText, onChange: (e) => setTestText(e.target.value), style: s.textarea,
            }),
            h('div', { style: { ...s.row, marginTop: 8 } },
              h('button', { type: 'button', style: s.btn, onClick: runTest }, '运行润色自测'),
            ),
            h('pre', {
              style: { whiteSpace: 'pre-wrap', fontSize: 12, maxHeight: 180, overflow: 'auto', background: C.bg2, padding: 8, borderRadius: 8, margin: '8px 0 0' },
            }, testOut),
          ),

          h('div', { style: s.card },
            h('div', { style: s.title }, h(WhaleAvatar, { size: 24 }), '按钮外观'),
            h('p', { style: s.hint }, '按住按钮拖动即可摆到屏幕任意位置；浮动后在按钮上滚动鼠标滚轮调整图标大小（16–96px）；双击按钮复位。位置和大小会保存，重启后仍在。'),
            h('div', { style: { ...s.row, marginTop: 8 } },
              h('span', { style: { fontSize: 12, minWidth: 92 } }, '图标大小 ' + uiPrefs.size + 'px'),
              h('input', {
                type: 'range', min: 16, max: 96, step: 2, value: uiPrefs.size,
                onChange: (e) => updateSharedUi({ size: Number(e.target.value) }),
                style: { flex: '1 1 180px' },
              }),
            ),
            h('div', { style: s.row },
              h('span', { style: s.pill }, uiPrefs.mode === 'float'
                ? '自由摆放 · x=' + uiPrefs.x + ', y=' + uiPrefs.y
                : '停靠在输入框旁'),
              h('button', {
                type: 'button', style: s.btnGhost,
                onClick: () => updateSharedUi({ ...DEFAULT_UI }),
              }, '恢复默认（停靠 + 20px）'),
            ),
          ),

          h('div', { style: s.card },
            h('div', { style: s.title }, '🔌 停用 / 启用插件'),
            h('p', { style: s.hint }, '点「停用插件」后，输入框旁的小鲸鱼娘图标和这个设置页会一起消失（后端控制面保留）。按 Alt + Shift + W 立即恢复，或在 DSH 插件面板重新启用。'),
            h('div', { style: s.row },
              h('button', {
                type: 'button',
                style: { ...s.btn, color: C.err },
                onClick: async () => {
                  try {
                    await post('/config', { enabled: false });
                    unmountUi();
                  } catch { /* 后端不可用时心跳仍会撤 UI */ }
                },
              }, '停用插件（隐藏图标与设置页）'),
              h('span', { style: s.pill }, '恢复：Alt + Shift + W'),
            ),
          ),

          h('div', { style: { ...s.hint, margin: 0 } },
            `统计：已优化 ${data.stats?.optimized ?? 0} · 失败 ${data.stats?.failed ?? 0} · 替换 ${data.stats?.replaced ?? 0} · 取消 ${data.stats?.cancelled ?? 0} · 当前工具 ${data.catalog?.kept ?? 0}/${data.catalog?.total ?? 0}`),
          msg ? h('div', { style: msg.includes('失败') ? s.error : s.okMsg }, msg) : null,
        );
      }

      // ── 挂载 / 卸载（关闭插件时两个座位必须一起撤）─────────────────────────
      let disposers = [];
      let mounted = false;
      let heartbeatTimer = null;
      let heartbeatSeq = 0;
      let missCount = 0;
      let ctxRef = null;

      /** 只撤 UI 座位，保留心跳：软停用后还要能靠心跳自动恢复。 */
      function unmountUi() {
        for (const d of disposers) { try { if (typeof d === 'function') d(); } catch { /* 已失效 */ } }
        disposers = [];
        mounted = false;
      }

      /** 彻底卸载（cordis 卸载模块 / 后端连续失联）。 */
      function teardown() {
        unmountUi();
        if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
        missCount = 0;
      }

      function configEnabled(config) {
        const value = config?.enabled;
        if (value === undefined || value === null) return true;
        if (typeof value === 'boolean') return value;
        if (typeof value?.get === 'function') {
          try { return value.get() !== false; } catch { return true; }
        }
        return value !== false;
      }

      /** 三个座位一起注册；软停用后重新启用时会被心跳再次调用。 */
      function mountUi(ctx) {
        if (mounted || !ctx || typeof ctx.slots?.inject !== 'function') return;
        try {
          const injectDispose = ctx.slots.inject('conversation.input.dock', () => {
            const regDispose = typeof ctx.slots?.register === 'function'
              ? ctx.slots.register({ name: 'conversation.input.dock', id: PKG, order: 25, inject: () => ({}) }, WhaleDock)
              : undefined;
            if (typeof regDispose === 'function') disposers.push(regDispose);
            return undefined;
          });
          if (typeof injectDispose === 'function') disposers.push(injectDispose);
        } catch { /* 宿主没有 dock 座位就跳过 */ }

        try {
          const settingsInject = ctx.slots.inject('settings.section', () => {
            if (typeof ctx.slots?.register === 'function') {
              const regDispose = ctx.slots.register(
                {
                  name: 'settings.section',
                  id: SECTION_ID,
                  order: 910,
                  label: () => '小鲸鱼提示词助手',
                },
                SettingsPanel,
              );
              if (typeof regDispose === 'function') disposers.push(regDispose);
            }
          });
          if (typeof settingsInject === 'function') disposers.push(settingsInject);
        } catch { /* 宿主没有 settings.section 座位就跳过 */ }

        try {
          const iconInject = ctx.slots.inject('settings.section.icon', () => {
            if (typeof ctx.slots?.register === 'function') {
              const iconDispose = ctx.slots.register(
                { name: 'settings.section.icon', id: SECTION_ID, order: 0 },
                SectionIcon,
              );
              if (typeof iconDispose === 'function') disposers.push(iconDispose);
            }
          });
          if (typeof iconInject === 'function') disposers.push(iconInject);
        } catch { /* 宿主没有 settings.section.icon 座位就跳过 */ }

        void get('/ui').then((d) => {
          if (d && d.ok && d.prefs) { Object.assign(sharedUi, d.prefs); broadcastUi(); }
        }).catch(() => null);

        mounted = true;
      }

      /**
       * 心跳同时承担三个职责：
       *   - 后端报 enabled=false（插件自身开关 / 宿主 patch disabled）→ 只撤 UI；
       *   - 后端恢复 enabled=true → 重新挂回三个座位，不用重启；
       *   - 后端控制面整体消失（cordis 真卸载）→ 连续 2 次失败后彻底停掉心跳。
       */
      function startHeartbeat() {
        if (heartbeatTimer) return;
        const beat = async () => {
          heartbeatSeq += 1;
          const alive = await post('/heartbeat', { seq: heartbeatSeq, mounted }).catch(() => null);
          if (!alive) {
            missCount += 1;
            if (missCount >= 2) teardown(); // ≤6s
            return;
          }
          missCount = 0;
          if (alive.ok === true && alive.enabled === false) { unmountUi(); return; }
          if (alive.ok === true && alive.enabled === true && !mounted && ctxRef) mountUi(ctxRef);
        };
        void beat();
        heartbeatTimer = setInterval(() => { void beat(); }, 3000);
      }

      /** UI 全撤后的复活入口：Alt + Shift + W（若 cordis 真卸载了，需宿主面板重新启用）。 */
      function installRescueHotkey() {
        if (typeof window === 'undefined' || window.__promptWhaleRescue) return;
        window.__promptWhaleRescue = true;
        window.addEventListener('keydown', (event) => {
          if (!event.altKey || !event.shiftKey || String(event.key || '').toLowerCase() !== 'w') return;
          event.preventDefault();
          void post('/config', { enabled: true }).then((r) => {
            if (r && r.ok && ctxRef && !mounted) mountUi(ctxRef);
          }).catch(() => null);
        });
      }
      installRescueHotkey();

      module.exports.name = PKG;
      module.exports.inject = ['slots'];
      module.exports.apply = function apply(ctx, config = {}) {
        teardown(); // 重复 apply / config reload 先撤旧注册
        ctxRef = ctx;
        if (!configEnabled(config)) return;
        if (!ctx || typeof ctx.effect !== 'function') return;
        mountUi(ctx);
        startHeartbeat();
        ctx.effect(() => teardown); // 宿主卸载模块时由 cordis 调用
      };
      return module.exports;
    },
  });
})();
