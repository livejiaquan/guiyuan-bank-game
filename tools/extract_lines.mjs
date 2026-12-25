// 把遊戲裡「直接給文字」的台詞（沒有 lines.json 群組的）找出來，連同該用誰的聲音，寫到 src/data/spoken.json。
// tools/gen_voices.py 讀這個檔去產生 public/voices/t_<hash>.mp3。spoken.json 只是產生器的輸入，遊戲不會 import。
//
// 怎麼找：
//   1. 語法樹（rollup/parseAst）找「說話的地方」：voice.say({ text })、talk.say(who, text)、珮珮姐的規則表 R(...)。
//      text 往回追：區域變數、函式參數（追到每個呼叫的地方）、pickOne(...) 這類挑一句的、表格（LINES.whisper、cell.say）。
//      只有 ledger.log／hud.toast／label 用到的字不會被當成台詞，因為它們不會流到說話的地方。
//   2. 直接 import 資料表（reaction-tables.js、errands.js）再掃一次，補上面追不到的。
//   3. 開場白和「問用途」的回嘴（events.js）：把事件庫每一筆實際跑一次，文字和性別都是確定的。
// 帶 ${…} 而且展不開的句子（A${n} 號、客訴內容）錄不了，留給瀏覽器語音。
//
// node tools/extract_lines.mjs [--verbose]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseAst } from 'rollup/parseAst';
import { voiceIdByName, textKey } from '../src/audio/voice-id.js';
import { castings } from './castings.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME = path.join(ROOT, 'src', 'game');
const FILES = ['peipei.js', 'lunch.js', 'reactions.js', 'reaction-tables.js', 'police.js', 'errands.js', 'shift.js', 'events.js', 'verdict.js'];
const VERBOSE = process.argv.includes('--verbose');
const LINES_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'lines.json'), 'utf8'));

// 客人的聲音：crowd.js 的 Customer 依 who／arch 決定 m、f、grandma。
// 表格的鍵如果是人設，就只錄那種人可能的聲音（事件庫裡 auntie／accountant 全是女的、grandma 全是阿嬤）。
const KEY_VOICES = { grandma: ['grandma'], elder: ['grandma'], lobbyGrandma: ['grandma'], auntie: ['f'], accountant: ['f'], mom: ['f'] };
const CUSTOMER = ['m', 'f'];
// by = 旁邊的人講的話，不是當事人
// 追得到文字、追不到是誰講的，但看程式就知道只有阿嬤會講的幾句
const VOICE_OVERRIDE = { '阿嬤看不懂啦，我拿回去給我兒子看。': ['grandma'], '少年仔，這自己種的，不甜不用錢。拿去跟同事分。': ['grandma'] };
const custVoices = (keys) => { if (keys.includes('by')) return CUSTOMER; for (const k of keys) if (KEY_VOICES[k]) return KEY_VOICES[k]; return CUSTOMER; };
// 優先順序（音檔預算不夠時從後面砍）：廣播、珮珮姐、襄理、警察、警衛、反應表裡的客人、其他
const PRI = { announcer: 0, coworker: 1, boss: 2, police: 3, guard: 4 };
const SKIP_KEYS = new Set(['log', 'v', 'id', 'slip', 'label', 'goal', 'long', 'icon', 'miss', 'hitLog', 'on', 'act', 'fb', 'who', 'to', 'action', 'expr', 'archetype', 'text', 'police', 'via', 'act']);

// ---------- 讀檔、建索引 ----------
const asts = new Map();
const methods = new Map(); // 方法名（私有的帶 #）→ [function node]
for (const f of FILES) {
  const ast = parseAst(fs.readFileSync(path.join(GAME, f), 'utf8'));
  asts.set(f, ast);
  (function walk(n, parent, cls) {
    if (!n || typeof n.type !== 'string') return;
    n.parent = parent; n.file = f; n.cls = cls;
    if (n.type === 'ClassDeclaration' || n.type === 'ClassExpression') cls = n;
    if (n.type === 'MethodDefinition' && n.kind !== 'constructor') {
      const name = (n.key.type === 'PrivateIdentifier' ? '#' : '') + n.key.name;
      n.value.methodName = name;
      if (!methods.has(name)) methods.set(name, []);
      methods.get(name).push(n.value);
    }
    for (const k in n) {
      if (k === 'parent' || k === 'cls') continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach((c) => walk(c, n, cls));
      else if (v && typeof v.type === 'string') walk(v, n, cls);
    }
  })(ast, null, null);
}
const each = (root, fn) => {
  (function walk(n) {
    if (!n || typeof n.type !== 'string') return;
    fn(n);
    for (const k in n) {
      if (k === 'parent' || k === 'cls') continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v.type === 'string') walk(v);
    }
  })(root);
};
const allCalls = [];
const thisAssigns = []; // this.X = expr
for (const ast of asts.values()) each(ast, (n) => {
  if (n.type === 'CallExpression') allCalls.push(n);
  if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && n.left.object.type === 'ThisExpression' && !n.left.computed) thisAssigns.push(n);
});
const isFn = (n) => n && (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || n.type === 'FunctionDeclaration');
const fnOf = (n) => { for (let p = n.parent; p; p = p.parent) if (isFn(p)) return p; return null; };
const propName = (m) => (m.computed ? (m.property.type === 'Literal' ? String(m.property.value) : null) : (m.property.type === 'PrivateIdentifier' ? '#' : '') + m.property.name);
const keyOf = (p) => (p.computed ? null : p.key.type === 'Literal' ? String(p.key.value) : p.key.name);

// 這個樣式（參數或宣告的左邊）裡 name 是從哪條路拿出來的：null = 沒有；[] = 整個；['a'] = .a
function patternPath(pat, name) {
  if (!pat) return null;
  if (pat.type === 'Identifier') return pat.name === name ? { path: [], def: null } : null;
  if (pat.type === 'AssignmentPattern') { const r = patternPath(pat.left, name); return r ? { path: r.path, def: r.def ?? (r.path.length ? null : pat.right), outerDef: pat.right } : null; }
  if (pat.type === 'ObjectPattern') {
    for (const p of pat.properties) {
      if (p.type !== 'Property') continue;
      const r = patternPath(p.value, name);
      if (r) return { path: [keyOf(p), ...r.path], def: r.def ?? (p.value.type === 'AssignmentPattern' ? p.value.right : null) };
    }
  }
  if (pat.type === 'ArrayPattern') {
    for (let i = 0; i < pat.elements.length; i++) { const r = patternPath(pat.elements[i], name); if (r) return { path: [String(i), ...r.path], def: r.def }; }
  }
  return null;
}

// 某個函式自己的範圍裡（不含更裡面的函式的宣告）對 name 的宣告和賦值
function localBindings(fn, name) {
  const out = [];
  (function walk(n, top) {
    if (!n || typeof n.type !== 'string') return;
    if (isFn(n) && !top) {
      if (n.type === 'FunctionDeclaration' && n.id?.name === name) out.push({ fn: n });
      // 更裡面的函式：它自己宣告了同名的東西就不算；單純賦值要算（closure）
      if (n.params.some((p) => patternPath(p, name))) return;
      let shadow = false;
      each(n.body, (m) => { if (m.type === 'VariableDeclarator' && patternPath(m.id, name) && fnOf(m) === n) shadow = true; });
      if (shadow) return;
    }
    if (n.type === 'VariableDeclarator') {
      const r = patternPath(n.id, name);
      if (r && (fnOf(n) === fn || !fnOf(n))) {
        const decl = n.parent, loop = decl.parent;
        if (loop?.type === 'ForOfStatement' && loop.left === decl) out.push({ elementsOf: loop.right, path: r.path });
        else if (n.init) out.push({ init: n.init, path: r.path, def: r.def });
      }
    }
    if (n.type === 'AssignmentExpression' && n.left.type === 'Identifier' && n.left.name === name) out.push({ init: n.right, path: [] });
    for (const k in n) {
      if (k === 'parent' || k === 'cls') continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach((c) => walk(c, false));
      else if (v && typeof v.type === 'string') walk(v, false);
    }
  })(fn.type === 'Program' ? fn : fn.body, true);
  return out;
}

const topCache = new Map();
function topBinding(file, name) {
  const k = file + ':' + name;
  if (topCache.has(k)) return topCache.get(k);
  const ast = asts.get(file);
  let res = null;
  for (let st of ast.body) {
    if (st.type === 'ImportDeclaration') {
      const sp = st.specifiers.find((s) => s.local.name === name);
      if (sp) { const from = path.basename(st.source.value); res = asts.has(from) ? { import: from, name: sp.imported?.name ?? name } : { external: true }; break; }
      continue;
    }
    if (st.type === 'ExportNamedDeclaration' && st.declaration) st = st.declaration;
    if (st.type === 'FunctionDeclaration' && st.id.name === name) { res = { fn: st }; break; }
    if (st.type === 'VariableDeclaration') {
      const d = st.declarations.find((x) => x.id.type === 'Identifier' && x.id.name === name);
      if (d) { res = { init: d.init }; break; }
    }
  }
  topCache.set(k, res);
  return res;
}

// ---------- 求值：一個式子可能是哪些「字面值節點」 ----------
// 回傳 [{ node, keys, ctx }]；keys = 走過表格的哪些鍵（用來判斷是哪種客人的台詞），ctx = 沿路綁定的（函式 → 哪一個呼叫）
const notes = { unresolved: new Map(), dynamic: new Map() };
const where = (n) => `${n.file}:${n.start}`;
const R1 = (node, keys, ctx) => [{ node, keys, ctx }];
const VALUE = new Set(['Literal', 'TemplateLiteral', 'ArrayExpression', 'ObjectExpression', 'FunctionExpression', 'ArrowFunctionExpression', 'FunctionDeclaration']);
const PASS = new Set(['replace', 'replaceAll', 'trim']);
const NO_FOLLOW = new Set(['openingLineFor', 'askReplyFor', 'roastLineFor']); // 這三個照事件庫實際跑（見下面）

function select(v, key) {
  // v 的 .key（key = null → 全部）
  const out = [];
  const n = v.node;
  if (n.type === 'ObjectExpression') {
    for (const p of n.properties) {
      if (p.type !== 'Property') continue;
      const k = keyOf(p);
      if (key === null ? !SKIP_KEYS.has(k) : k === key) out.push({ node: p.value, keys: [...v.keys, k], ctx: v.ctx, lazy: true });
    }
  } else if (n.type === 'ArrayExpression') {
    if (key !== null && /^\d+$/.test(key)) { if (n.elements[+key]) out.push({ node: n.elements[+key], keys: v.keys, ctx: v.ctx, lazy: true }); } else if (key === null) for (const e of n.elements) if (e) out.push({ node: e, keys: v.keys, ctx: v.ctx, lazy: true });
  }
  return out;
}
const force = (list, depth) => list.flatMap((v) => (v.lazy ? ev(v.node, v.ctx, depth + 1).map((r) => ({ ...r, keys: [...v.keys, ...r.keys] })) : [v]));
const selectPath = (vals, p, depth) => p.reduce((acc, k) => force(acc.flatMap((v) => select(v, k)), depth), vals);

function callSites(fn) {
  if (fn.methodName) {
    const name = fn.methodName, priv = name.startsWith('#'), unique = (methods.get(name)?.length ?? 0) === 1 && name !== 'say';
    return allCalls.filter((c) => c.callee.type === 'MemberExpression' && propName(c.callee) === name
      && (priv ? c.file === fn.file : unique || (c.callee.object.type === 'ThisExpression' && c.cls === fn.cls)));
  }
  let name = fn.id?.name;
  if (!name && fn.parent?.type === 'VariableDeclarator' && fn.parent.id.type === 'Identifier') name = fn.parent.id.name;
  if (!name) return [];
  return allCalls.filter((c) => c.callee.type === 'Identifier' && c.callee.name === name && c.file === fn.file && lookup(c.callee, new Map(), 0).some((r) => r.node === fn));
}

function lookup(id, ctx, depth) {
  const name = id.name;
  for (let fn = fnOf(id); fn; fn = fnOf(fn)) {
    for (let i = 0; i < fn.params.length; i++) {
      const pp = patternPath(fn.params[i], name);
      if (!pp) continue;
      const fromCall = (call, c2) => {
        const arg = call.arguments[i];
        let vals = [];
        if (arg && arg.type !== 'SpreadElement') vals = selectPath(ev(arg, c2, depth + 1), pp.path, depth);
        const missing = !arg || (pp.path.length && !vals.length);
        if (missing) { const d = pp.def ?? (arg ? null : pp.outerDef); if (d) vals = ev(d, c2, depth + 1); }
        return vals;
      };
      if (ctx.has(fn)) return fromCall(ctx.get(fn), ctx);
      return callSites(fn).flatMap((call) => fromCall(call, new Map(ctx).set(fn, call)));
    }
    const b = localBindings(fn, name);
    if (b.length) return b.flatMap((x) => bind(x, ctx, depth));
  }
  // 檔案最上層
  const top = topBinding(id.file, name);
  if (!top || top.external) return [];
  if (top.fn) return R1(top.fn, [], ctx);
  if (top.import) { const t2 = topBinding(top.import, top.name); return t2?.fn ? R1(t2.fn, [], ctx) : t2?.init ? ev(t2.init, ctx, depth + 1) : []; }
  return top.init ? ev(top.init, ctx, depth + 1) : [];
}
function bind(x, ctx, depth) {
  if (x.fn) return R1(x.fn, [], ctx);
  if (x.elementsOf) return selectPath(force(ev(x.elementsOf, ctx, depth + 1).flatMap((v) => select(v, null)), depth), x.path, depth);
  let vals = selectPath(ev(x.init, ctx, depth + 1), x.path, depth);
  if (!vals.length && x.def) vals = ev(x.def, ctx, depth + 1);
  return vals;
}

function calleeFns(call, ctx, depth) {
  const c = call.callee;
  if (c.type === 'Identifier') return NO_FOLLOW.has(c.name) ? [] : lookup(c, ctx, depth).map((r) => r.node).filter(isFn);
  if (c.type === 'MemberExpression') {
    const name = propName(c);
    if (!name || name === 'say') return [];
    const list = methods.get(name) ?? [];
    if (name.startsWith('#')) return list.filter((f) => f.file === call.file);
    return list.length === 1 || c.object.type === 'ThisExpression' ? list.filter((f) => list.length === 1 || f.cls === call.cls) : [];
  }
  return [];
}
function returnsOf(fn) {
  if (fn.type === 'ArrowFunctionExpression' && fn.body.type !== 'BlockStatement') return [fn.body];
  const out = [];
  each(fn.body, (n) => { if (n.type === 'ReturnStatement' && n.argument && fnOf(n) === fn) out.push(n.argument); });
  return out;
}

// 有哪一條路追不到就加一：用來判斷「這個式子是不是每一種可能都追到了」
let misses = 0;
function ev(node, ctx = new Map(), depth = 0) {
  const r = ev1(node, ctx, depth);
  if (!r.length) misses++;
  return r;
}
function ev1(node, ctx, depth) {
  if (!node || depth > 40) return [];
  switch (node.type) {
    case 'Literal': case 'TemplateLiteral': case 'ArrayExpression': case 'ObjectExpression':
    case 'FunctionExpression': case 'ArrowFunctionExpression':
      return R1(node, [], ctx);
    case 'ConditionalExpression': return [...ev(node.consequent, ctx, depth + 1), ...ev(node.alternate, ctx, depth + 1)];
    case 'LogicalExpression': return [...ev(node.left, ctx, depth + 1), ...ev(node.right, ctx, depth + 1)];
    case 'SequenceExpression': return ev(node.expressions.at(-1), ctx, depth + 1);
    case 'AssignmentExpression': return ev(node.right, ctx, depth + 1);
    case 'ChainExpression': return ev(node.expression, ctx, depth + 1);
    case 'Identifier': return node.name === 'undefined' ? [] : lookup(node, ctx, depth);
    case 'MemberExpression': {
      const key = propName(node);
      if (node.object.type === 'ThisExpression') {
        if (!key) return [];
        return thisAssigns.filter((a) => a.cls === node.cls && propName(a.left) === key && a.right !== node).flatMap((a) => ev(a.right, ctx, depth + 1));
      }
      if (key === 'length') return [];
      let keys = [key];
      if (key === null) {
        // 表格[變數]：變數每一種可能都追得到（例如參數傳進來的 'boss'）就只取那幾格，否則整張表都算
        const before = misses;
        const ks = ev(node.property, ctx, depth + 1);
        if (misses === before && ks.length && ks.every((k) => k.node.type === 'Literal' && ['string', 'number'].includes(typeof k.node.value))) keys = [...new Set(ks.map((k) => String(k.node.value)))];
      }
      const bases = ev(node.object, ctx, depth + 1);
      return force(keys.flatMap((k) => bases.flatMap((v) => select(v, k))), depth);
    }
    case 'CallExpression': {
      const c = node.callee;
      if (c.type === 'MemberExpression' && PASS.has(propName(c))) return ev(c.object, ctx, depth + 1); // 沒有 {n}／{o} 的句子 replace 完還是原句
      if (c.type === 'MemberExpression' && propName(c) === 'filter') return ev(c.object, ctx, depth + 1);
      if (c.type === 'MemberExpression' && propName(c) === 'fresh') return node.arguments.flatMap((x) => ev(x, ctx, depth + 1)); // 挑還沒講過的（police.js、director.js）：每一句都可能講到
      return calleeFns(node, ctx, depth).flatMap((fn) => returnsOf(fn).flatMap((r) => ev(r, new Map(ctx).set(fn, node), depth + 1)));
    }
    default: return [];
  }
}

// 字面值節點 → 字串。展不開的樣板回報成 dynamic。
function strings(v, depth = 0) {
  const n = v.node;
  if (!n || depth > 6) return [];
  if (n.type === 'Literal') return typeof n.value === 'string' ? [{ text: n.value, keys: v.keys, node: n }] : [];
  if (n.type === 'TemplateLiteral') {
    let acc = [n.quasis[0].value.cooked];
    for (let i = 0; i < n.expressions.length; i++) {
      const parts = [...new Set(ev(n.expressions[i], v.ctx, 10).flatMap((r) => strings(r, depth + 1)).map((s) => s.text))];
      const whole = isStatic(n.expressions[i], v.ctx);
      if (!parts.length || acc.length * parts.length > 6) { notes.dynamic.set(where(n), n); return []; }
      if (!whole) notes.dynamic.set(where(n), n); // 只錄得到其中幾種組合
      acc = acc.flatMap((a) => parts.map((p) => a + p + n.quasis[i + 1].value.cooked));
    }
    return acc.map((text) => ({ text, keys: v.keys, node: n }));
  }
  if (n.type === 'ArrayExpression') return n.elements.flatMap((e) => (e ? ev(e, v.ctx, 10).flatMap((r) => strings({ ...r, keys: [...v.keys, ...r.keys] }, depth + 1)) : []));
  if (n.type === 'ObjectExpression') return force(select(v, null), 10).flatMap((r) => strings(r, depth + 1));
  return [];
}
// 這個式子是不是每一種可能都追得到字面值（粗略：有呼叫、成員存取追不到就不算）
function isStatic(e, ctx) {
  if (e.type === 'Literal') return true;
  if (e.type === 'ConditionalExpression') return isStatic(e.consequent, ctx) && isStatic(e.alternate, ctx);
  if (e.type === 'Identifier') { const b = fnOf(e) ? localBindings(fnOf(e), e.name) : []; return b.length > 0 && b.every((x) => x.init && isStatic(x.init, ctx)); }
  return false;
}

// ---------- 收集 ----------
const out = new Map(); // text → { voices: Map(voice → pri), src: Set }
const perFile = {};
function add(text, voices, src, pri = null) {
  if (typeof text !== 'string') return;
  text = text.trim();
  voices = VOICE_OVERRIDE[text] ?? voices;
  if (!text || text.includes('{') || !/[\u4e00-\u9fff]/.test(text)) return; // {n}／{o} 是執行時才填的
  let e = out.get(text);
  if (!e) out.set(text, (e = { voices: new Map(), src: new Set() }));
  e.src.add(src);
  for (const v of voices) {
    if (!LINES_JSON.voices[v]) throw new Error(`lines.json 沒有 ${v} 這個聲音（${text}）`);
    const p = pri ?? PRI[v] ?? (src === 'reaction-tables.js' ? 5.5 : 6);
    e.voices.set(v, Math.min(e.voices.get(v) ?? 99, p));
  }
}
// 名字（或 talk.say 的 who）→ 聲音。回傳 null = 是客人，照表格的鍵決定。
const WHO = { peipei: 'coworker', boss: 'boss', guard: 'guard', you: 'self' };
function voicesByName(expr, ctx) {
  if (!expr) return null;
  const names = ev(expr, ctx).flatMap((r) => (r.node.type === 'Literal' && typeof r.node.value === 'string' ? [r.node.value] : r.node.type === 'TemplateLiteral' && !r.node.expressions.length ? [r.node.quasis[0].value.cooked] : [null]));
  if (!names.length || names.includes(null)) return null;
  const ids = names.map((n) => voiceIdByName(n));
  return ids.includes(null) ? null : [...new Set(ids)];
}
function emit(textExpr, ctx, speakerOf, sink) {
  const vals = ev(textExpr, ctx);
  const strs = vals.flatMap((v) => strings(v).map((s) => ({ ...s, ctx: v.ctx })));
  if (!strs.length && !(textExpr.type === 'Literal' && textExpr.value === null)) notes.unresolved.set(where(sink), sink);
  for (const s of strs) if (s.node.file !== 'errands.js') add(s.text, speakerOf(s.ctx) ?? custVoices(s.keys), s.node.file); // errands 的 [誰, 講什麼] 在下面成對處理
}
const objProps = (objExpr, ctx) => {
  // { a, b, ...o } → 可能的幾種屬性組合
  let variants = [{ props: new Map(), ctx }];
  for (const p of objExpr.properties) {
    if (p.type === 'Property') { const k = keyOf(p); for (const v of variants) v.props.set(k, p.value); continue; }
    const spreads = ev(p.argument, ctx).filter((r) => r.node.type === 'ObjectExpression');
    if (!spreads.length) continue; // 展不開的是口氣、優先順序這類附加選項，不影響這句話本身
    variants = variants.flatMap((v) => spreads.flatMap((sp) => objProps(sp.node, sp.ctx).map((o) => ({ props: new Map([...v.props, ...o.props]), ctx: o.ctx }))));
  }
  return variants;
};
const isNull = (n) => !n || (n.type === 'Literal' && n.value === null);

for (const call of allCalls) {
  const c = call.callee;
  // 珮珮姐的規則表
  if (c.type === 'Identifier' && c.name === 'R' && call.file === 'peipei.js' && call.arguments.length >= 3) {
    const extra = call.arguments[3]?.type === 'ObjectExpression' ? new Map(call.arguments[3].properties.map((p) => [keyOf(p), p.value])) : new Map();
    const to = extra.get('to')?.value; // 這句是客人講的（to: 'ref'）
    for (const s of strings({ node: call.arguments[2], keys: [], ctx: new Map() })) add(s.text, to ? CUSTOMER : ['coworker'], call.file);
    for (const n of extra.get('then')?.elements ?? []) {
      const p = new Map(n.properties.map((q) => [keyOf(q), q.value]));
      const who = p.get('who')?.value;
      for (const s of strings({ node: p.get('say'), keys: [], ctx: new Map() })) add(s.text, WHO[who] ? [WHO[who]] : CUSTOMER, call.file);
    }
    continue;
  }
  if (c.type !== 'MemberExpression' || propName(c) !== 'say') continue;
  const owner = c.object.type === 'MemberExpression' ? propName(c.object) : c.object.type === 'Identifier' ? c.object.name : null;
  if (owner === 'voice') {
    const arg = call.arguments[0];
    if (arg?.type !== 'ObjectExpression') continue;
    if (call.cls?.id?.name === 'Talk') continue; // Talk 的排隊：內容從 talk.say(...) 那邊來
    const variants = objProps(arg, new Map());
    if (!variants.length) notes.unresolved.set(where(call), call);
    for (const v of variants) {
      const P = v.props;
      if (!P.has('text') || !isNull(P.get('group')) || !isNull(P.get('key'))) continue;
      emit(P.get('text'), v.ctx, (ctx) => {
        const sp = P.get('speaker');
        if (sp) { const ids = ev(sp, ctx).map((r) => r.node.value).filter((x) => LINES_JSON.voices[x]); if (ids.length) return ids; return null; }
        return voicesByName(P.get('name'), ctx);
      }, call);
    }
  } else if (owner === 'talk') {
    if (call.cls?.id?.name === 'Peipei' && fnOf(call)?.methodName === 'say') continue; // 規則表那幾句上面處理過了
    const [who, text, opts] = call.arguments;
    if (opts?.type === 'ObjectExpression') {
      const P = new Map(opts.properties.filter((p) => p.type === 'Property').map((p) => [keyOf(p), p.value]));
      if (!isNull(P.get('group')) || !isNull(P.get('key'))) continue;
    }
    emit(text, new Map(), (ctx) => {
      const ws = ev(who, ctx);
      if (ws.length === 1 && ws[0].node.type === 'Literal') return WHO[ws[0].node.value] ? [WHO[ws[0].node.value]] : null;
      if (ws.length === 1 && ws[0].node.type === 'ObjectExpression') { const nm = ws[0].node.properties.find((p) => keyOf(p) === 'name'); return nm ? voicesByName(nm.value, ws[0].ctx) : null; }
      return null;
    }, call);
  }
}
const fromSinks = new Set(out.keys());

// ---------- 荒唐事件的台詞表：聲音直接寫在表裡（mf = 男女都可能） ----------
const absurd = await import(pathToFileURL(path.join(GAME, 'absurd', 'lines.js')));
for (const group of Object.values(absurd.LINES)) for (const [v, text] of Object.values(group)) add(text, v === 'mf' ? CUSTOMER : [v], 'absurd/lines.js', 3);

// ---------- 2. 資料表直接掃一次（補追不到的） ----------
const tables = await import(pathToFileURL(path.join(GAME, 'reaction-tables.js')));
const tableOnly = [];
(function walk(v, keys, idx = 0) {
  if (typeof v === 'string') {
    const k = keys.at(-1);
    if (!['say', 'line', 'by'].includes(k) && !['LINES', 'CAUGHT', 'CATCH'].includes(keys[0])) return;
    if (keys[0] === 'CATCH' && keys[1] === 'boss') { add(v, ['boss'], 'reaction-tables.js'); return; } // 接住丟回來那一段，襄理出來講的兩句
    const staff = keys[0] === 'STAFF';
    if (!out.has(v.trim()) && !v.includes('{')) tableOnly.push(`${keys.join('.')}: ${v}`);
    // 同一個人被丟第一、二、三次各一句：越後面越少人聽到，預算不夠時先砍第三次的
    add(v, staff ? [keys[1]] : custVoices(keys), 'reaction-tables.js', staff ? null : keys[0] === 'HIT' ? 5 + Math.min(idx, 2) / 10 : 5);
  } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, keys, i));
  else if (v && typeof v === 'object') for (const k in v) if (!SKIP_KEYS.has(k)) walk(v[k], [...keys, k], idx);
})({ HIT: tables.HIT, HURT: tables.HURT, ROAST: tables.ROAST, REJECT: tables.REJECT, CAUGHT: tables.CAUGHT, DM: tables.DM, STAFF: tables.STAFF, ARRIVAL: tables.ARRIVAL, LINES: tables.LINES, CATCH: tables.CATCH }, []);

const { ERRANDS } = await import(pathToFileURL(path.join(GAME, 'errands.js')));
for (const d of ERRANDS) for (const pair of [d.line, d.done]) if (pair) { const id = voiceIdByName(pair[0]); add(pair[1], id ? [id] : CUSTOMER, 'errands.js'); }

// 防身用品那一包：第一格是聲音（cust = 客人，男女各一份），後面是台詞
const { WEAPON_LINES } = await import(pathToFileURL(path.join(GAME, 'mayhem', 'weapon-lines.js')));
for (const [id, ...texts] of Object.values(WEAPON_LINES)) for (const t of texts) add(t, id === 'cust' ? CUSTOMER : [id], 'weapon-lines.js', PRI[id] ?? 5);

// 追捕（chase-lines.js）：每句 [台詞, how]，外層是誰講的；大廳客人男女各錄一份
const { CHASE_LINES } = await import(pathToFileURL(path.join(GAME, 'chase-lines.js')));
const CHASE_WHO = { cop: ['police'], peipei: ['coworker'], boss: ['boss'], guard: ['guard'], crowd: CUSTOMER };
for (const [id, part] of Object.entries(CHASE_LINES)) for (const [text] of Array.isArray(part) ? part : Object.values(part).flat()) add(text, CHASE_WHO[id], 'chase-lines.js', PRI[CHASE_WHO[id][0]] ?? 5);

// 保釋過場（bail-lines.js）：格式一樣，多一個 self＝你自己選的回答
const { BAIL_LINES } = await import(pathToFileURL(path.join(GAME, 'bail-lines.js')));
for (const [id, part] of Object.entries(BAIL_LINES)) for (const [text] of Object.values(part).flat()) add(text, id === 'self' ? ['self'] : CHASE_WHO[id], 'bail-lines.js', id === 'self' ? 2 : PRI[CHASE_WHO[id][0]] ?? 5);

// lines.json 裡男女各錄一份的群組，客人是阿嬤時也會講到（shift.js 用 speaker: c.voice 的那幾組）
const GRANDMA_GROUPS = ['cust_angry', 'cust_slam', 'cust_leave_angry', 'cust_money_rain', 'cust_flat', 'cust_thanks'];
for (const g of GRANDMA_GROUPS) for (const t of LINES_JSON.lines[g].items) add(t, ['grandma'], 'lines.json', 5);
// 其他檔案裡直接寫死的：voice.say({ name: '某人', text: '…' })，還有奧客告狀時襄理出來講的（rage.js 的 #boss）
for (const f of fs.readdirSync(GAME, { recursive: true }).filter((x) => x.endsWith('.js') && !FILES.includes(x))) {
  const src = fs.readFileSync(path.join(GAME, f), 'utf8');
  for (const [, name, text] of src.matchAll(/voice\.say\(\{ name: '([^']+)', text: '([^']+)'/g)) if (voiceIdByName(name)) add(text, [voiceIdByName(name)], path.basename(f), 2);
  for (const [, text] of src.matchAll(/#boss\('[^']*', '([^']+)'/g)) add(text, ['boss'], path.basename(f), 2);
}
// 奧客鬧起來的（game/rage-lines.js）：罵的用 _mad 的聲音，跟 rage.js 的 CALM 同一份名單；你先開口的那幾句還沒錄的才收
const { RAGE, STAFF_SAY, GREET } = await import(pathToFileURL(path.join(GAME, 'rage-lines.js')));
for (const [k, L] of Object.entries(RAGE)) for (const t of L) add(t, /^(sneak|won|scared|beaten|victim)$/.test(k) ? CUSTOMER : CUSTOMER.map((v) => `${v}_mad`), 'rage-lines.js', 3);
for (const [k, L] of Object.entries(STAFF_SAY)) for (const t of L) add(t, [k.replace('_far', '')], 'rage-lines.js');
for (const [, text, key] of Object.values(GREET).flatMap((g) => (Array.isArray(g[0]) ? g : [g]))) if (!key) add(text, ['self'], 'rage-lines.js', 2);

// 日常的客人（game/daily-people.js）和同事好的時候（game/peipei-help.js）：誰講的寫在表裡，直接收
const { PEOPLE, NICE, BOSS_GIFT } = await import(pathToFileURL(path.join(GAME, 'daily-people.js')));
for (const e of PEOPLE) for (const t of [e.open, e.mid, e.done, e.wait, ...e.hit, e.dm]) if (t) add(t, [e.arch === 'grandma' ? 'grandma' : e.look.female ? 'f' : 'm'], 'daily-people.js', 3);
{ const V = { m: 'm', f: 'f', g: 'grandma' }, walk = (o, mad) => { for (const [k, v] of Object.entries(o)) if (Array.isArray(v)) for (const t of v) add(t, [mad ? `${V[k]}_mad` : V[k]], 'daily-people.js', 3); else walk(v, mad || /^(hothead|stand|butt)$/.test(k)); }; walk(NICE, false); }
for (const t of BOSS_GIFT) add(t, ['boss'], 'daily-people.js');
// 不能辦的退件之後他怎麼說、辦完走的時候怎麼說（game/verdict.js）
const { VERDICTS, FAREWELL } = await import(pathToFileURL(path.join(GAME, 'verdict.js')));
for (const v of Object.values(VERDICTS)) for (const o of [v.say, v.again]) for (const [k, l] of Object.entries(o ?? {})) for (const t of [l].flat()) add(t, [k], 'verdict.js', 3);
for (const [k, l] of Object.entries(FAREWELL)) for (const t of l) add(t, k === 'care' ? ['m', 'f', 'grandma'] : ['m', 'f'], 'verdict.js', 3);
const { HELP } = await import(pathToFileURL(path.join(GAME, 'peipei-help.js')));
for (const [k, L] of Object.entries(HELP)) {
  if (/^(shoo|boss)$/.test(k)) for (const [a, b] of L) { add(a, ['coworker'], 'peipei-help.js'); add(b, k === 'boss' ? ['boss'] : CUSTOMER, 'peipei-help.js'); }
  else for (const t of [L].flat().flatMap((x) => (typeof x === 'string' ? x : Object.values(x)))) add(t, { aceCust: CUSTOMER, aceGuard: ['guard'], guardNice: ['guard'], bossNice: ['boss'] }[k] ?? ['coworker'], 'peipei-help.js');
}

// 罵人的（src/talk/swears.js）：聲音是 m_mad／f_mad，音檔照「唸的字」錄，字幕另外一份
const { SWEARS, spoken } = await import(pathToFileURL(path.join(ROOT, 'src', 'talk', 'swears.js')));
const mute = new Map(); // 唸的字 → 要能消音的詞，錄音時順便記下時間
for (const l of Object.values(SWEARS).flat()) mute.set(spoken(l), [...(l[3] ?? l[2]).matchAll(/\[(.*?)\]/g)].map((m) => m[1]));
for (const l of Object.values(SWEARS).flat()) add(spoken(l), [`${l[0]}_mad`], 'talk/swears.js', 2);

// ---------- 3. 開場白、問用途的回嘴：事件庫每一筆實際跑一次 ----------
const ev_ = await import(pathToFileURL(path.join(GAME, 'events.js')));
const { dressAll } = await import(pathToFileURL(path.join(GAME, 'casebook.js'))), { warmUp } = await import(pathToFileURL(path.join(GAME, 'daily-people.js'))); // 遊戲載入時配好的樣子
const events = dressAll(warmUp(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'events.json'), 'utf8')).events));
for (const { e, voice } of castings(events)) {
  const open = ev_.openingLineFor(e), ask = ev_.askReplyFor(e, voice);
  // 帶金額的開場白每個金額一句，數量多，排最後
  add(open, [voice], 'events.js', e.amount && open?.includes(e.amount) ? 7 : 6);
  add(ask, [voice], 'events.js', 6);
  // 用廣播嗆這位客人：挑哪一句跟號碼有關，號碼全部跑過
  for (let n = LINES_JSON.announce.from; n <= LINES_JSON.announce.to; n++) add(ev_.roastLineFor(e, n, ev_.accountInfoFor(e, n), voice), ['announcer'], 'events.js', 2);
}

// ---------- 輸出 ----------
const list = [...out.entries()].map(([text, e]) => {
  const voices = [...e.voices.keys()].sort();
  return { text, voices, pri: Math.min(...e.voices.values()), src: [...e.src].sort().join('+'), pris: Object.fromEntries(e.voices), ...(mute.get(text)?.length && { mute: mute.get(text) }) };
});
list.sort((a, b) => a.pri - b.pri || a.src.localeCompare(b.src));
// 每個聲音各自的優先順序不一樣時才留 pris
for (const it of list) if (new Set(Object.values(it.pris)).size <= 1) delete it.pris;

const seen = new Map();
for (const it of list) for (const v of it.voices) {
  const k = textKey(v, it.text);
  if (seen.has(k)) throw new Error(`雜湊撞號：${k}（${seen.get(k)} / ${v}|${it.text}）`);
  seen.set(k, `${v}|${it.text}`);
}
// --check：不寫檔，把結果印成 JSON（tools/voice-coverage.mjs 用）
if (process.argv.includes('--check')) {
  const at = (n) => { const s = fs.readFileSync(path.join(GAME, n.file), 'utf8'); return { file: n.file, line: s.slice(0, n.start).split('\n').length, code: s.slice(n.start, n.end).replace(/\s+/g, ' ').slice(0, 160) }; };
  process.stdout.write(JSON.stringify({ list, unresolved: [...notes.unresolved.values()].map(at), dynamic: [...notes.dynamic.values()].map(at) }));
  await new Promise((r) => process.stdout.write('', r)); process.exit(0);
}
fs.writeFileSync(path.join(ROOT, 'src', 'data', 'spoken.json'), JSON.stringify(list, null, 0).replace(/\},\{/g, '},\n{') + '\n');

for (const it of list) for (const f of it.src.split('+')) { perFile[f] ??= { lines: 0, clips: 0 }; perFile[f].lines++; perFile[f].clips += it.voices.length / it.src.split('+').length; }
const byVoice = {}, byPri = {};
for (const it of list) for (const v of it.voices) { byVoice[v] = (byVoice[v] ?? 0) + 1; const p = it.pris?.[v] ?? it.pri; byPri[p] = (byPri[p] ?? 0) + 1; }
console.log(`${list.length} 句、${seen.size} 個音檔 → src/data/spoken.json`);
console.log('每個檔案（句數／音檔數）：', Object.entries(perFile).map(([f, n]) => `${f} ${n.lines}/${Math.round(n.clips)}`).join('、'));
console.log('每個聲音：', JSON.stringify(byVoice));
console.log('每個優先順序：', JSON.stringify(byPri));
console.log(`只在資料表掃到（說話的地方沒追到）：${tableOnly.length} 句`);
console.log(`追不到內容的說話處：${notes.unresolved.size}、帶變數錄不了（或只錄得到部分）的樣板：${notes.dynamic.size}`);
if (VERBOSE) {
  const src = (n) => fs.readFileSync(path.join(GAME, n.file), 'utf8');
  const show = (n) => { const s = src(n); const line = s.slice(0, n.start).split('\n').length; return `  ${n.file}:${line}  ${s.slice(n.start, Math.min(n.end, n.start + 150)).replace(/\n\s*/g, ' ')}`; };
  console.log('\n[追不到]'); for (const n of notes.unresolved.values()) console.log(show(n));
  console.log('\n[樣板]'); for (const n of notes.dynamic.values()) console.log(show(n));
  console.log('\n[只在資料表]'); for (const t of tableOnly) console.log('  ' + t);
  console.log('\n[只從說話處追到、不在資料表]', [...fromSinks].length);
}
