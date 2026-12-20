# MBP-Canon 0.1 — 跨语言 Canonicalization 实施规范（F-05）

Status: **frozen / implemented**。本规范固化 A1 的 hash 语义，**不是** RFC 8785 (JCS) 的完整实现，也不以“对齐标准”为由改动既有 revision。
实现：`mbp/src/canonical.mjs`（Node/JS）；独立参考：`mbp/tools/mbp_canon.py`（Python）；测试：`mbp/test/07_canonicalization.test.mjs`（5 tests，含 200 个 doubles fuzz）。
版本常量：`CANONICAL_VERSION = 'mbp-canon/0.1'`；新导入的 manifest 可记录 `meta.canonicalization`（**不进 revision**）。

## 1. 输入与输出

- 输入必须是 JSON 数据类型：null / boolean / string / number / array / object。
- 输出是 **UTF-8 字节串**：无 BOM、无缩进、无空白、无尾随换行。
- 输出可由 JSON 解析器读回；等价于一种确定性的 JSON 文本表示。
- `canonicalJson(value)` 返回该字符串；`canonicalBytes(value)` 返回 UTF-8 Buffer。
- `partHash(array)` = `"sha256:" + sha256hex(UTF-8(canonicalJson(array)))`。

## 2. 值规则（normative）

### 2.1 Object 键顺序（与 RFC 8785 的关键差异）

- Object 的键按 **Unicode code point 升序** 排序（逐个 code point 比较；不是 locale，不是 UTF-16 code unit 顺序）。
- 例子（同一对象）：
  - 键 `"a"` (U+0061) < `"\uE000"` (57344) < `"\uFF61"` (65377) < `"😀"` (U+1F600)。
  - 结果：`{"a":"ascii","\uE000":"bmp-private-use","\uFF61":"halfwidth","😀":"non-bmp"}`。
  - 若按 **UTF-16 code unit**（RFC 8785/JCS 的规则），`😀` 的 lead surrogate 是 0xD83D，会排在 E000/FF61 前面 —— 结果会不同。
- **为什么不用 JCS 的 UTF-16 排序**：A1 已用 code point 排序生成了真实 revision（例如 `rev_5bf43b0d…`）。A2-0 不为了追标准而静默改变历史 hash。
  `RFC 8785` 的其他规则（数字最短表示、无空白等）我们进行了参考；**MBP-Canon 0.1 不声称 JCS 合规**。
  若未来要 JCS 互通，必须定义 `MBP-Canon 0.2`（新 canonical version），并对旧 revision 提供显式转换策略，不得原地修改已有 revision。

### 2.2 String

- 必须是 well-formed Unicode（没有 lone surrogate）；`assertWellFormedString` 检测 `U+D800–DFFF` 不成对即抛错。
- 转义规则采用 ECMAScript `JSON.stringify` 语义：
  - `"` → `\"`，`\` → `\\`；`\b \f \n \r \t` 用短转义；其他 U+0000–U+001F 用 `\u00xx`（小写 hex）。
  - 非 ASCII（包括 emoji、中文）保持 UTF-8 字面字符（不 `\u` 转义）；`/` 不转义；U+2028/U+2029 保持字面。
- 键名也按同样规则转义并验 unicode。

### 2.3 Number

- 仅 finite IEEE-754 double；NaN / ±Infinity / BigInt 抛 TypeError。
- `-0` 归一化为 `0`（输出 `"0"`）。
- 使用 ECMAScript Number→string（`JSON.stringify(number)`）的最短可回读表示：
  - `1e-6 <= |x| < 1e21` 用十进制（无 `+` 号、无多余 `.0`）；其他用指数形如 `1e-7`, `1e+21`, `5e-324`（e 后无前导零；正指数带 `+`）。
  - 例子：`[0,1,-1,0.1,1e-6,1e-7,1e20,1e21,9007199254740991,1e300,5e-324,1.2345678901234567]`
    → `[0,1,-1,0.1,0.000001,1e-7,100000000000000000000,1e+21,9007199254740991,1e+300,5e-324,1.2345678901234567]`。
- 跨语言：独立 Python 实现必须先生成与 JS 相同的 double（`json.loads(..., parse_int=float, parse_float=float)`），再用相同最短表示规则输出。

### 2.4 Array

- 顺序保持，不排序。
- 数组孔洞（sparse array）非法，抛 TypeError（不能静默写空位）。
- 集合型数组（entities/relations/constraints/assets）由调用者在 hash 前按各自规则排序（见 REVISION_HASH_SPEC §2），canonical 函数本身**不替你排序**。

### 2.5 Boolean / null

- `true`, `false`, `null` 字面量。

### 2.6 undefined / function / symbol / 其他

- JavaScript object 中值为 `undefined` 的属性：**忽略**（同 JSON.stringify；JSON 里本来没有 undefined）。
  这不会改变旧数据（旧数据无 undefined）。
- 顶层 undefined、function、symbol、BigInt 等：抛 TypeError，不静默忽略。
- 循环对象引用：`computeRevision` 通过 `assertNoCycles` 拒绝（`TypeError: cyclic object reference`）；`canonicalJson` 自身不保证检测所有循环（调用者必须在 hash 前 `assertNoCycles`）。
- 任意类实例/Date/Map 等非纯 JSON 对象：不支持；只接受 JSON data model（plain object/array）。
- `toJSON` 不会被调用（不会模拟 JSON.stringify 的 toJSON）。

## 3. 数字与字符串的测试覆盖（F-05）

- `mbp/test/fixtures/canonical-vectors.json` 有 7 组向量：嵌套对象/数组、non-BMP 键、转义+U+2028、数字边界、空 key、深嵌套、混合 Unicode 键。
- `07_canonicalization.test.mjs`：
  - 断言 non-BMP 按 code point 排序（含反向断言：与 UTF-16 顺序不同）；
  - 断言数字边界与转义；
  - 断言 NaN/Infinity/BigInt/function/lone surrogate/sparse array 被拒绝；
  - 调用 Python 独立实现得到相同 canonical bytes + sha256；
  - 200 个确定性 double fuzz（Python 与 Node 相同）。
- 另做本地 fuzz：509 个数字/指数边界，Python vs JS 0 mismatch（临时测试，未进 suite）。

## 4. 跨语言实现一致性（已验证）

| 实现 | 代码 | 调用 |
|---|---|---|
| JS（生产）| `mbp/src/canonical.mjs` | `canonicalJson`, `sha256HexText` |
| Python（参考，独立）| `mbp/tools/mbp_canon.py` | `python3 mbp/tools/mbp_canon.py vectors.json` |

两边对同一组 values 输出 `canonical` 字符串与 `sha256(canonical UTF-8)`：
- 7 组固定 vectors：**全部一致**
- 200 个 fuzz doubles：**全部一致**
- 509 个额外数字 fuzz（执行时临时）：**0 mismatch**

## 5. Hash 输入范围（与 A1 完全一致）

`revisionInput(manifest)` 只包含：
`format, formatVersion, projectId, projectName? , units, crs, parts, assets`。
排除：`revision`（自引用）、`meta`、`stats`、`storage`（物理布局）、`history`、preview、derived、error 等。
完整公式仍为：

```
preimage = "mbp-revision-input/0.1\n" + canonicalJson(revisionInput(manifest))
revision = "rev_" + hex(sha256(UTF-8(preimage)))
```

因此：
- 同一内容、不同 storage layout（single 或 sharded、bucket 数量不同）→ **同一 revision**。
- A2-0 re-import Vena 的 revision 仍为 **`rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2`**（A1 原值）。
- 不因 canonicalization 修复而改变旧 A1 revision；旧 single-layout 的 `revisions/<rev>.json` 仍可读。

## 6. 变更政策

- 版本号在 `CANONICAL_VERSION` 常量；任何会改变字节表示的改动必须新建版本（如 `mbp-canon/0.2`），并写迁移说明/兼容测试；不得静默改。
- 新字段只在 `meta.canonicalization`（可选，不进 revision）。

## 7. 残余限制

- 我们验证的是 JS/Python 实际生成的值；没有对 PHP/Java/Go 等所有语言实现做测试。规范文本足以让他人实现。
- JCS 互操作性不支持（键排序差异）。若需要跨标准工具验证，需新 canonical version。
- 没有处理 Unicode normalization（不做 NFC/NFD 规范化；字符串按原样比较/转义）。调用者输入应自己确定 normal form。
