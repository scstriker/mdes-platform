# 取数演练｜联影医疗的境外业务占比

[返回问答方案](README.md) · [切回型号档案](../02-product/03-umr.md)

**用同一家公司的两份年报，演示一个有答案的问题和两个仍要追问的问题。** 此处是对公开年报的离线核算，不属于一期数据，也未写入正式问答库。试点只覆盖联影医疗一个披露主体、2024 和 2025 两个财年。它不能回答整个龙头样本近五年的变化。

## 研究问题

> 从 uMR Jupiter 详情页进去，想知道联影医疗 2025 年境外主营业务占比比上一年增加了多少，这部分有多少来自 Jupiter？

建议在上述年报已经审核发布的条件下，给出以下答复。

> 按终端客户装机所在地划分，联影医疗境外主营业务收入占主营业务收入的比重从 2024 年的 22.46% 升至 2025 年的 25.79%，提高 3.33 个百分点。两张地区表均未单列 uMR Jupiter，无法据此拆出该型号的收入或贡献。

答复状态为 `partial`。第一句可引用，第二句说明分解限度。只有一期样本时返回 `unavailable`。若提问只说“海外收入占比”，须先区分主营业务收入、全部营业收入和某个产品分部。用户已明确限定主体、范围和期间时无需重复确认。

## 证据表

金额以人民币元存储，原始精度到分。两年均以公司年报“主营业务分地区情况”的境内与境外之和为分母，再与同一节的分行业表复核。

| 财年 | 境内 | 境外 | 主营合计 | 复算占比 | 证据定位 |
|---|---:|---:|---:|---:|---|
| 2024 | 7663905596.11 | 2220155164.73 | 9884060760.84 | 22.46% | [年报第 64 页地区表](https://global.united-imaging.com/-/media/uih/pdf/investor/20250430-cn/united-imaging-healthcare-annual-report-for-2024.pdf#page=64) · [第 61 页地域口径](https://global.united-imaging.com/-/media/uih/pdf/investor/20250430-cn/united-imaging-healthcare-annual-report-for-2024.pdf#page=61) |
| 2025 | 9759811040.99 | 3392520179.93 | 13152331220.92 | 25.79% | [年报第 97 页地区表](https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=97) · [第 92 页地域口径](https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=92) |

本例新设受限指标 `overseas_main_business_share`，分子与分母同为主营口径。与[通用指标](01-ontology.md)的 `overseas_share` 分开登记。2025 年境外主营收入同比增长 52.81%，该增速与占比提升的 3.33 个百分点分属两种运算。以未舍入比率求差，再保留两位小数。

## 在产品页如何走通

1. `resolve` 将页面锚定到 `mdl-umr-jupiter`。沿已审企业关系找到 `ent-united-imaging`，先核对注册人与年报披露主体。把答复主语明确切换为公司，并在答案上标“企业背景”。
2. `scope` 读取 13 的证券与主体、14 的主营口径和 16 的地域附注。记录合并范围、年报版本、装机地口径与完整性。38 的海关出口不参与计算。境外机构名单必须另取子公司或研发机构证据。
3. `metric` 逐期核对地区合计及分行业合计，按年计算占比与变动。`inspect` 检查每一个数的行列和版本。任何一期表头变为客户注册地或发货地，停止计算跨年差值。
4. `links` 检查有无已审“型号 × 地区 × 财年”收入表。没有时保留公司结论，拒绝按成交数量、产品线收入或磁共振出口占比分摊。若用户索要五年趋势，只能返回已覆盖的两个年点，并列出缺失财年，不画连续五年曲线。

### 复算脚本

在 Node.js 运行。输入金额使用分，除法在展示环节才舍入。脚本只核数值，不能替代核验原始披露。

```js
const pct = (n, d) => {
  if (d <= 0n) throw Error("分母必须为正")
  const a = n < 0n ? -n : n
  const bp = (2n * a * 10000n + d) / (2n * d)
  return (n < 0n ? "-" : "") + (bp / 100n) + "." + String(bp % 100n).padStart(2, "0")
}
const [cn0, x0, t0] = [766390559611n, 222015516473n, 988406076084n]
const [cn1, x1, t1] = [975981104099n, 339252017993n, 1315233122092n]
if (cn0 + x0 !== t0 || cn1 + x1 !== t1) throw Error("地区合计冲突")
const result = [pct(x0,t0), pct(x1,t1), pct(x1*t0-x0*t1,t0*t1), pct(x1-x0,x0)]
if (result.join("/") !== "22.46/25.79/3.33/52.81") throw Error("计算结果异常")
console.log(result)
```

**增加数据后的复验**　只引入 2025 年报时可以算当年占比，不能给同比。再引入 2024 年报及地域定义后才能比较。撤回任一年报的口径证据时，旧报告保留历史引文和勘误，当前版暂停跨年比较。此用例独立于 24 题基线。
