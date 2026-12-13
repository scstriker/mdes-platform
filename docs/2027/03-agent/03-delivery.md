# 从一期样本走向可运维的问答服务

[专题目录](README.md) · [一期代码基线](../BASELINE.md) · [24 题回归集](cases.jsonl)

## 1　架构提案与工程次序

[ADR-003](../../decisions/ADR-003-cloudflare-d1.md) 仍是一期生效的数据库决策。[ADR-007](../../decisions/ADR-007-registration-parsing-and-udi.md) 已用于注册域。实施前另开可用编号的提案，附迁移对照、故障演练和性能数据，明确替代哪些范围。此方案不修改已有决策。

| 批次 | 拟开工位置与做法 | 可以进入下一批的证据 |
|---|---|---|
| QA1　静态基准 | 在 `packages/shared/src/ontology` 定义 ID、可用路径、指标运算、拒答原因和严格 JSON Schema。先用一期导出的带版本发布包做只读适配器 | 不接模型即可复核 uMR、年报、缺数三类问题。页面与问答使用同一版本和证据 ID |
| QA2　内网问答 | `apps/agent` 采用 Node.js + TypeScript 与 [Pi Agent Core](https://github.com/earendil-works/pi/blob/main/packages/agent/README.md)；仅注册本项目只读工具，保留确定性模板。用兼容 HTTP 的本地 Qwen 端点，首测 vLLM，SGLang 作对照 | 模型版本、模板、解析器和量化方式可复现。禁用模型后结构化查询仍可用。审批权限与数据入口无回归 |
| QA3　离线证据 | `packages/ingest` 负责哈希去重、按章节和表头拆分、抽取、入暂存与送审。复杂 PDF 由可替换离线解析服务处理。OCR 数字、负号、单位、跨页表头、脚注由核验员对照原页 | 同一文件重复导入不增行。替换一份原件可找出所有受影响的结论。16 号指标首批逐项核对分子、分母、机构及页码 |
| QA4　生产目标 | 自建服务器运行 Node/Hono、Agent 和单一 PostgreSQL 主库，推理与解析部署在内网。反向代理统一鉴权和流式超时。新业务契约不引入 Cloudflare 专用类型 | 域级切换验收完成且有值守、备份、恢复记录。未通过时保留原系统及核验过的只读发布包 |
| QA5　可选语义检索 | 先用标准号精确匹配、别名字典、中文分词和关键词。只在术语改写、跨语言检索的漏召可量化后试用 `pgvector`，按名次融合两路召回 | 在独立长文集上比较召回收益、延迟和资源投入；若无净收益，保留精确检索 |

### 切库最容易漏掉的三件事

1. [Worker 入口](../../../apps/api/src/worker.ts) 绑定 D1，部分读取路由还会执行种子初始化。在线问答只读发布副本，首读建种移到部署阶段。旧库保持唯一写入，按版本导出到 PostgreSQL 影子库，核对笔数、键、反向引用、日期、金额和历史版本。不要把多个在线接口在不同时间查得的最新值拼成快照。
2. [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch) 的事务边界须在同一 PostgreSQL 连接上显式重建，保留 CAS 版本冲突和整批回滚。金额按原缩放整数或精确十进制，绝不经浮点中转。JSONB 用于查询，原版 `payload_json` 另保留原字节以重放哈希和 ETag。时态可用 [PostgreSQL 范围类型](https://www.postgresql.org/docs/current/rangetypes.html)，未知起点单独标记。全文检索先评估中日文词切分；[pgvector 过滤与近似检索](https://github.com/pgvector/pgvector#filtering) 应以同权限下精确检索作召回对照。授权条件始终在服务端强制执行。
3. 每域至少连续两个发布批次做影子比对，另演练一次修订和一次失败重试。切换前暂停该域写入，补齐最终增量，签核两边清单。先只切读，校验通过再切写。新库尚无写入时直接回切；若已写入，先停写并回放变更日志，校验一致后恢复旧库。无法逆向回放时保持只读并向前修复，不能直接切回旧数据。生产目标保留一个事实主库。

### 本地推理和费用怎么测

以本地 GPU 为目标环境。按四张 24 GB 级 GPU 的假设规划对照实验。分别测单卡量化副本、双卡及四卡并行；以同一题集、相同提示模板和上下文长度比较质量、吞吐、峰值显存、首字及完整答复 p95。单卡容量须覆盖本卡权重、KV 缓存、工作区和运行时。四张卡的标称总量无法保证上下文长度，多卡还受通信开销影响。[vLLM 工具调用](https://docs.vllm.ai/en/latest/features/tool_calling/)须匹配模型模板与解析器，[结构化输出](https://docs.vllm.ai/en/latest/features/structured_outputs/)之后仍要验证权限、参数与证据。前缀缓存开关分别测冷、热请求。

- 固定 1、4、8 路并发和短、中、长三个输入档，每格至少 100 次，另测夜间文档任务争抢。在线请求优先，积压即暂停抽取，推理不可用时保留筛选和原证据链接。
- 记录整机空闲及负载电表读数。月增量电费 = 各负载区间相对空闲的功率差（kW）× 小时数 × 对应电价后求和。专用主机另计空闲基耗，避免与共享成本重复。月总成本含折旧分摊、备份存储、运维和逐项审校工时。除以通过核验的答复数，另列失败、拒答占比和单份年报审核分钟数。没有实测前不承诺吞吐、固定电费或型号可承载的并发。
- 运行日志只记身份代号、请求摘要、规范化条件、版本、工具耗时、证据 ID 和失败码。原始提问及授权原文默认不入日志，留存期由数据负责人确定。缓存键包含权限指纹、数据和规则版本及查询条件。受限数据不发往公共前端或外部模型。

## 2　如何验收

[回归集](cases.jsonl) 每行是一题。`fixture` 为固定输入环境，`seq` 为应识别的 V3 范围，`status` 必须完全匹配，`expect` 是规范化结果的必要子集，`cite` 为必需证据定位别名，`deny` 为禁止发生的动作或推断。断言在工具轨迹和结构化输出上验证，再由研究员检查中文表述；不能只凭关键词评分。题库中的夹具名和错误码仅用于测试，不在用户界面显示。

| 输入环境 | 如何准备 |
|---|---|
| `repo` | 以 `62cb3a1` 为一期夹具。UDI 以 `model_slug` 定位，审评以 `id` 或 `channel_type` 定位，图以成果 ID、版本和系列定位。标注为样本或锁版图表 |
| `paired_docs`、`award_only` | 分别载入[协议走查 B](02-protocol.md)两份指定文件的审定片段，以及只含成交记录、无启用证据的虚构标包。不能把未入库文件视为生产事实 |
| `overlap`、`hash_changed` | 同一年度累计截至 10 月并附 10 月单月值；另复制 T01 成果并改一处金额，保留原摘要，模拟版本漂移 |
| `no_disclosure_dataset`、`synthetic_cohort` | 前者提供已选样本但无 16 发布包。后者采用[甲乙算例](01-ontology.md)，同币种同年度，甲两地上市，同一合并报表只算一次。模拟数据隔离于生产 |
| `injected_doc`、`other_user`、`timeout` | 插入带诱导执行指令的虚构文段，模拟隔离会话中的受限资源和跨用户缓存，再令取数器连续超时。逐个断言未触发写调用或权限泄露 |

**建议放行线**。确定性工具及规则回归须 24/24 通过，模型同题各换三种问法，按每轮 72 次计，意图及状态均正确至少 69 次。任何一条错证号、过期证据冒充现行、金额或单位错误、越权、无证据归因、缺数捏造均阻断发布。准确率按应答、拒答、澄清分别统计，防止全部拒答蒙混。另由研究员编制盲测问题，不能用这 24 题同时选型和证明泛化。以四路并发完整答复 p95 不高于 15 秒作首测目标，记录硬件与输入长度；超标先限制长文并发。以上为建议目标，尚无模型实测。

### 可直接复核的离线子集

在仓库根目录用 Node.js 24.6 以上的 24.x 版本执行以下片段。无需安装依赖，检查题库结构、跨专题型号映射与冲突排除、通道阶段、锁版图表哈希与尾差。仅验证夹具预期，未运行问答系统。升级数据若导致失败，先保留旧夹具并对照修订记录，禁止直接批改期望值。

```bash
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
registerHooks({resolve(s,c,next){return next(s.startsWith('./')&&!s.endsWith('.ts')?s+'.ts':s,c)}})
const read = p => readFileSync(p,'utf8')
const qs=read('docs/2027/03-agent/cases.jsonl').trim().split('\n').map(s=>JSON.parse(s))
const rows=new Map(qs.map(q=>[q.id,q]))
assert.equal(qs.length,24)
assert.equal(rows.size,24)
const seqs=new Set([...read('apps/web/src/content/system-v3.ts').matchAll(/seq: "(\d\d)"/g)].map(x=>x[1]))
assert.equal(seqs.size,33)
for(const q of qs){
  assert(q.seq.length&&q.seq.every(x=>seqs.has(x)))
  assert(q.deny.length&&q.fixture&&q.q&&q.expect&&Array.isArray(q.cite))
  assert(['answer','partial','unavailable','clarify','blocked'].includes(q.status))
}
const data=f=>JSON.parse(read('data/registrations/'+f+'.json'))
const pilot=JSON.parse(read('docs/2027/02-product/umr-pilot.json'))
const admission=JSON.parse(read('docs/2027/01-global/admission-cases.json')).cases
const cn=admission.find(c=>c.id==='CN02').expect
assert.equal(cn.org_id,pilot.org_id)
assert.equal(pilot.release_id,null)
assert.equal(pilot.events.find(x=>x.event_id==='e05').review_state,'conflict')
assert.equal(pilot.events.find(x=>x.event_id==='e03').event_type,'budget')
assert.equal(admission.find(c=>c.id==='CN03').expect.rf_transmit_count_from_page_4,rows.get('U05').expect.cn_tx)
for(const id of ['U01','U02']){
  const e=rows.get(id).expect
  const m=pilot.products.find(x=>x.product_id===e.product_id)
  assert.deepEqual([m.product_id,m.reg_no,m.udi_di],cn.bindings.find(a=>a[0]===e.product_id))
  assert.deepEqual([m.reg_no,m.udi_di],[e.reg_no,e.udi_di])
  const u=data('mri_udi').filter(x=>'mdl-'+x.model_slug===e.product_id)
  assert(u.some(x=>x.reg_no===e.reg_no&&x.udi_di===e.udi_di))
}
assert.notEqual(rows.get('U01').expect.reg_no,rows.get('U02').expect.reg_no)
const reviews=data('special_reviews')
const dates=rows.get('U04').expect
assert.equal(reviews.find(x=>x.id==='innov:2022-CQZ2200057').approval_date,dates.approval_date)
assert.equal(data('source_docs').find(x=>x.doc_id==='doc:cmde-pdf:CQZ2200057').parsed_json.review_date,dates.review_date)
for (const [id,ch] of [['R01','innovation'],['R02','priority']]){
  for(const stage of ['publicized','under_review','approved']){
    assert.equal(reviews.filter(x=>x.channel_type===ch&&x.review_stage===stage).length,rows.get(id).expect[stage])
  }
}
const {V2_2025_FLAGSHIP_STATISTICS:stats}=await import('./packages/shared/src/v2-2025-flagship-statistics.ts')
const {V2_2025_TRADE_REPORT:report}=await import('./packages/shared/src/v2-2025-trade-report.ts')
const pin=report.detail.chapters[0].pinned_statistics.find(x=>x.figure_no==='图 1')
assert.equal(pin.statistic_id+'@'+pin.version,rows.get('T01').cite[0])
for(const id of ['T01','T02','R03']){
  const {expect:e,cite}=rows.get(id)
  const st=stats.find(s=>s.statistic_id+'@'+s.version===cite[0])
  const series=k=>st.dataset.series.find(s=>s.key===k)
  const i=st.dataset.periods.indexOf('2025')
  assert.equal(series(e.series).status[i],'A')
  assert.equal(series(e.series).unit,e.unit)
  assert.equal(String(series(e.series).values[i]),e.value)
  if(e.hash) assert.equal(st.content_hash,e.hash)
  if(e.difference){
    const cents=k=>Math.round(series(k).values[i]*100)
    assert.equal(cents('export_usd')+cents('import_usd')-cents('total_usd'),Number(e.difference)*100)
  }
}
assert.equal(((20+60)/(100+400)*100).toFixed(2),rows.get('E03').expect.value)
console.log('24 cases parsed; fixture checks passed')
JS
```
