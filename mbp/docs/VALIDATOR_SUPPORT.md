# A2-0-5 · Validator 可靠性（F-08）

> 实现：`mbp/src/validate.mjs`；schemas: `mbp/schema/*.schema.json`；测试：`08_validator_keywords.test.mjs`（4）、既有 `02_schema_validation.test.mjs`（7）。

## 1. 支持的 JSON Schema 关键字（实际执行，且仅此）

`SUPPORTED_SCHEMA_KEYWORDS`（导出于 `validate.mjs`）：

`type, required, properties, additionalProperties, items, enum, const, pattern, minLength, maxLength, minItems, maxItems, minimum, maximum`

语义：
| 关键字 | 语义 |
|---|---|
| `type` | 支持 `null/boolean/string/number/integer/array/object`；`number` 接受 integer；`integer` 要求 `Number.isInteger` |
| `required` | object 的必需属性名数组 |
| `properties` / `additionalProperties` | 对已知属性递归校验；`false` 拒绝未知属性；object schema 也校验未知属性 |
| `items` | 数组逐项；`minItems`/`maxItems` 长度 |
| `enum` / `const` | 用 JSON 值相等（当前取值仅 primitive；对象值的 JSON 字符串比较未承诺按深层等价——schema 未使用） |
| `pattern` | RegExp 测试字符串 |
| `minLength`/`maxLength` | 字符串长度（UTF-16 code units；与 JS 语义一致） |
| `minimum`/`maximum` | 数字上下界 |

允许但不产生校验效果的 annotation：`$schema, $id, $comment, title, description, default, examples`。

## 2. 未知关键字 → 硬错误（F-08 核心）

- `findUnknownSchemaKeywords(schema)` 递归检查 root / `properties.*` / `items` / `additionalProperties`；
  返回 `{path, keyword}` 列表。
- `validateSchema(schema,value)` 第一次看见一个 schema 对象就调用 `assertSupportedSchema`；
  若有不在白名单的关键字 → **`UNSUPPORTED_SCHEMA_KEYWORD: <keyword> at <path>`** 抛出。
  不再“静默忽略”。
- schema 文件被加载时也做 keyword 检查（`SCHEMAS` 内部无未知关键字；test 08 逐文件断言 `findUnknownSchemaKeywords(...)===[]`）。
- 例子：`{type:'object', properties:{a:{type:'string', format:'email'}}}` 会在验证时报 `UNSUPPORTED_SCHEMA_KEYWORD: format`，不会当作通过。
- 未实现的 `$ref/$defs/allOf/anyOf/oneOf/not/patternProperties/...` 都是未知关键字 → 必须显式报错；
  如果以后要使用，需要先实现+测试或引入成熟库（见 §4）。

## 3. 可靠性与测试

- `08_validator_keywords.test.mjs`：
  - 四个 production schema 无未知关键字；
  - 根/嵌套/items 未知关键字都报错；annotation 可接受；
  - 每个上述关键字都有 positive/negative 用例（16 对）；
  - 真实 1583-entity Vena 仍通过 `validateProject`。
- 既有 `02_schema_validation.test.mjs`：manifest/entity/relation 正负例、parent 拒绝、重复 id、悬空关系、asset 引用、hash mismatch。
- `validateProject` 的语义校验仍保留（独立于 JSON Schema）：ID 唯一、relation endpoints 存在/不重复、asset refs 在 manifest.assets、
  part-hash/revision（verifyHashes 时）。**不是**用 JSON Schema 取代业务校验。

## 4. 评估成熟 JSON Schema 2020-12 实现（未引入）

本地环境有一个独立的 Ajv 8.20.0（MIT；位于另一个项目的 node_modules，不在本包依赖中）。实际用 Ajv 2020 做了交叉检查：
- `strict:false, allErrors:true` 编译 4 个 schema，对当前 import 的 manifest + 1583 entities + 1657 relations ⇒ **0 errors**；
  Ajv 同样拒绝了带 `parent` 的 entity。
- `strict:true` 下 Ajv 抛 `strictRequired`：`manifest.schema` 的 `parts` 用了 `additionalProperties`+`required` 但没有 `properties`
  ——我们的 schema 是 pattern-map 写法。若要采用 Ajv 的 strict 默认，必须改 schema 或关 strict；不是必须。
- 体积/依赖：Ajv 8.20.0 是独立 npm 包（MIT），会引入约多 MB 的依赖树（未在此仓库做 install 记录）；A2-0 没有把它加入 `package.json`。
- 决策：**A2-0 继续用自带 validator + strict unknown-keyword guard**。理由：
  1. 我们真正用的关键字只有 14 个，全部有正/负测试；
  2. 业务语义校验（ID/引用/asset/hash/constraint）本来就不在 JSON Schema；
  3. 无新增依赖：可复现/离线/体积/供应链风险更小；
  4. 未知关键字已显式报错，解决了 A1 的“静默忽略”风险。
  如果未来 schema 复杂度上升（`$ref`、组合关键字、跨语言验证），再评估引入 Ajv 2020 并固定版本/许可/体积。
- 未提交/复现限制：Ajv 交叉检查使用的是另一项目路径下的本地包，不是同仓库可复现的依赖；此点已披露。
  核心测试套件不依赖 Ajv。

## 5. 已知限制

- 不实现 JSON Schema 规范的全部关键字（见 §1/§2）；任何未来 schema 不能使用未列关键字（会报错）。
- `enum/const` 的深度相等用 JSON.toString 写法；仅对当前 primitive 场景保证。若以后用对象 enum 要改。
- `pattern` 是 JS RegExp；没有跨语言 ECMA-262 一致性保证。
- `format` 不执行（未知关键字报错）。
- annotation 关键字不验证值的类型（例如 `title` 用错类型不报错；schema 文件中自身约定）。
