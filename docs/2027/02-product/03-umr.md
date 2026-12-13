# uMR Jupiter 与 uMR 880　试点核查档案

[实施与验收](README.md) · [阅读路径](01-page.md) · [标准与比较判据](02-assessment.md) · [逐项复演数据](umr-pilot.json)

**供评审核对，数据截点为 2026-12-13。** 两款设备均出自上海联影医疗科技股份有限公司。可直接比较的是名义主磁场强度。技术审评文件还给出了 Jupiter 在特定版本下的射频设计、适用限制和试验结果。缺乏同协议、同终点的两机对照，无法据此评价临床优劣。下文“核对”指查阅所列公开资料，尚未经过平台正式发布审核。

## 1　从一期记录还原两张身份页

| 字段 | uMR Jupiter | uMR 880 |
|---|---|---|
| 型号主键及路由 | `mdl-umr-jupiter` · `/products/umr-jupiter` | `mdl-umr-880` · `/products/umr-880` |
| 中国证号 | 国械注准20223061141，见[上海目录第 33 项](https://sheitc.sh.gov.cn/ywl/20230510/135f9ef9fd94478da5ad5abf3ba50cca.html)及下方河南公告的型号对应 | 国械注准20213060700，见[上交所披露文件第 105 页第 11 项](https://static.sse.com.cn/stock/disclosure/announcement/c/202203/001116_20220319_HLMP.pdf#page=105)。近期延续或变更待查 |
| 准入时间与通道 | 2022-08-26 技术审评建议准予，2022-08-31 批准日期见[汇编副本第 176 项](https://www.ylzbzz.org.cn/uploadfile/2024/0903/20240903012334673.pdf#page=24)。[第 11 页](https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=11) 创新特别审查受理号 CQTS2100202 与注册受理号 CQZ2200057 分存 | 仓库常规注册样本标 2021-09-05，[第三方记录](https://www.vedeng.com/zhucezheng/gc/258483.html)标 2021-09-06。待核注册原件，暂不对外给出精确日或现行状态。不能由历史证号推算当前有效性 |
| 最小销售单元 GS1 DI | [06971576830336](https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928)，仓库记录发布于 2022-09-20 | [06971576830268](https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683026820220404072036351)，仓库记录发布于 2022-04-15 |
| 主磁场强度 | [审评报告第 4 页](https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4)与[联影 2025 年报第 21 页](https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=21)均支持 5 T | [联影 2025 年报第 22 页](https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=22)列为 3 T |
| 适用与版本 | 该次审评范围限定患者体重 **大于 20 kg**，用于临床 MRI 诊断。[第 6 页](https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=6)记录软件发布版本 R002、使用期限 10 年 | 年报中的神经、体部、心脏用途按企业介绍展示，注册核准原文待补 |
| 射频与孔径 | 中国审评报告第 4 页支持多通道控制，8 通道容积发射线圈另引企业年报。中国配置 60 cm 需补原件 | 目录中的“双源并行发射”“70 cm”仅链向产品线，暂不进入核定参数 |
| 梯度幅值与切换率 | 同上年报披露 120 mT/m、200 T/m/s | 年报明确为单轴 80 mT/m、200 T/m/s。两机工况未对齐，暂不计算幅值增幅 |

两条 DI、分类码 `06-09-03`、包装级别来自[一期 UDI 文件](../../../data/registrations/mri_udi.json)。本次未取得 UDID 两条详情正文，只完成了与[审评记录](../../../data/registrations/special_reviews.json)、目录及纠偏迁移的内部交叉核对。正式发布前应取对应批次原始行或官方详情复核。另须把[转载通稿](https://www.ccfdie.org/zryyxxw/ylqx/jgdt/webinfo/2022/09/1653725132413318.htm)的网页发布日期 2022-09-09 与实际批准日分开。它支持获批事实，正文没有精确批准日与证号。

**标准核查。** Jupiter 在 2022 年已有新版磁共振专用标准的自测材料，审评报告明确列出的符合标准仍包括旧版。两者可并存。880 不能继承前者的自测关系。详见[版次与证据矩阵](02-assessment.md)。

**临床评价。** [审评报告第 7–8 页](https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=8)记录一项开放、多中心、单组目标值试验，纳入 149 名受试者，采集 284 例图像。研究以影像质量优良率为主要指标，不能把图像数当人数，也不能写成与 880 对照的诊断准确率。

## 2　按事件核对招采与使用

以下仅作精选证据，不汇总为市场均价、装机量或全国覆盖率。金额单位为人民币万元。设备配置、附带服务、税费口径与采购时点可能不同。

| 型号与日期 | 事实 | 来源与处理 |
|---|---|---|
| Jupiter · 2024-08-10 | 深圳市龙华区中心医院开机启用 | [区卫健局 8 月 15 日公告](https://www.szlhq.gov.cn/lhwshjhsyj/gkmlpt/content/11/11499/post_11499809.html)指明型号。计为一条启用证据，不能与西安采购关联到同一实物 |
| Jupiter · 2024-12-13 | 西安交大二附院，WXZB(2024)-016，1 套，4980.00 | [院方公告第三、四项](https://www.xjefy.cn/defsyy/info/2191/424301.htm)同时提供成交金额和标的行。保留为 07 成交记录 |
| Jupiter · 2026-11-12 | 河南省人民医院单一来源采购公示，预算 4800.00 | [公示 2043880](https://pyssfq.zfcg.henan.gov.cn/henan/content?channelCode=H601301&infoId=2043880)可核型号及证号。仓库 `deal-henan-lankao-2023` 的[原链接](https://lankao.zfcg.henan.gov.cn/henan/content?channelCode=H601301&infoId=2043880)关联同一公示，不能支持 2023-11-20 成交 4650.00。旧行隔离，待查其真正出处 |
| Jupiter · 2026-12-10 | 河南省人民医院，豫财单一采购-2026-173，1 项，4786.00 | [成交公告 2058396 第二项](https://pyshlq.zfcg.henan.gov.cn/henan/content?infoId=2058396)包含安装、培训、售后等服务。另建成交事件，不能覆盖公示，也不能作为裸机价格 |
| 880 · 2025-08-22 | 上海九院祝桥项目，包 2 列 uMR880，1500.00。包 3 列 uMR 系列，1299.50 | [中国政府采购网第三、四项](https://www.ccgp.gov.cn/cggg/dfgg/zbgg/202508/t20250822_25213485.htm)的摘要总额显示零。保留分项原值并标记摘要冲突，包 3 只归系列。待复核前均不计入型号成交统计 |
| 880 · 2026-03-11 | 浙江省中医院，数量 1，1420.00 | [中国政府采购网第三、四项](https://www.ccgp.gov.cn/cggg/dfgg/zbgg/202603/t20260311_26259374.htm)指明型号，供应商为浙江物产中大医药有限公司。品牌与供应商分存 |
| 880 · 日期未确定 | 深圳市宝安区中医院资料中提到拥有该机型 | [市政府医院介绍](https://www.sz.gov.cn/hospital/bayy/baqzyy/content/mpost_9379505.html)仅作机构设备持有线索。不推断启用日或与某次采购同机 |

河南门户有时只展示标题和附件。上述金额依据公告正文的可检索版本摘录，待归档原件并复核后再发布。浙江项目同样需补存原页。示例数据区分可查样例与正式发布。

## 3　同名跨境，不同配置

[FDA K250246 第 5、8、9 页](https://www.accessdata.fda.gov/cdrh_docs/pdf25/K250246.pdf#page=9)将 K233673 作为 predicate，两栏都写 uMR Jupiter，均列 5 T、患者可用孔径 60 cm、8 个发射通道。**第 9 页 SuperFlex Large-24 在新申报栏为有，对照栏为无。** 于是可核对两次美国申报及配置差异，不能因同名把所有线圈选件回填至中国型号。美国同名记录留在独立核查区，欧盟和日本尚未取得这两款的已审准入关联，不能显示为“未获准入”。

### 欧洲启用和日本采购能否计入这两款设备

以下为对国内 [JSON 样本](umr-pilot.json)的补充核查，独立验收。两例用于测试能否保留真实事件，又不跨越证据范围。

| 查到什么 | 归档方式 | 研究员追问时如何回答 |
|---|---|---|
| [马德里自治区政府 2026-09-28 消息](https://www.comunidad.madrid/noticias/2026/09/28/comunidad-madrid-pionera-europa-primera-unidad-resonancia-magnetica-5t)提到 San Rafael 医院 5 T 设备启用。[运营方 HT Médica 9 月 29 日文章](https://htmedica.com/ht-medica-san-rafael-inauguran-primera-unidad-resonancia-magnetica-5-teslas-europa/)在介绍 5 T 的段落明确写出 uMR Jupiter | 08，辖区 EU，成员国 ES。前者支持场所与事件，后者支持型号。两条证据共指一次启用，保存各自发布日期。确认后可列为该型号的西班牙使用线索，具体配置留空 | 可说当地有该型号启用报道。不能据此填写 CE 证号、首获证日、销售价格或在欧销量。也不能把[企业在 2024 年展会时的状态说明](https://www.united-imaging.com/en/news-center/uih-news-list/2024-02-23-en)直接当作今天的状态 |
| [北海道大学 3 T 成交](https://www.jetro.go.jp/gov_procurement/national/articles/384874/2026031101230163.html)没有型号。[日本添文](https://www.pmda.go.jp/PmdaSearch/kikiDetail/ResultDataSetPDF/820990_307AIBZX00035000_A_01_01#page=1)明确命名 uMR Ultra | 前者只可进入 07 的品类成交。后者保留其自己的认证号。两个来源没有足够证据彼此连接 | 不得把采购分配给 880，也不得用 Ultra 的认证号给 880 或 Jupiter 补空 |

**回放步骤**　仅加载马德里政府稿时保留品类事件。加入运营方资料时出现型号关联候选，审定前不入型号合计。重复加载两文不增加事件。撤回型号证据后保留品类启用事件，撤回型号关联并使引用它的当前回答失效。全程欧洲准入计数不增加。08 的此项小样用于验证归因，境外批量装机采集仍按扩展矩阵排在 C 波。

企业关联只跳转联影法人档案。政策可引用上海名单的产品名称、企业和证号，不能据该名单新增一笔审批。专利及论文没有完成型号级审定，暂留检索入口。贸易只显示磁共振所属品类的整机与零件背景。三处均不自动计算本型号贡献。

## 4　如何复演

[JSON](umr-pilot.json) 是未发布的核查样例，短键只在样例内唯一。`evidence` 的键为 `evidence_id`，以文档和页段定位。`events` 演示一个原件多行以及预算、成交、启用分开。预算 e03 只作背景，`indicator_id=null`，不得写入 07 成交明细。`expected` 供未来接口测试对照，**不表示已写入生产**。

1. 以两条 `product_id` 连接一期 UDI 与审评样本。证号、DI 均保留字符串及前导零。将 880 的证号替换成 Jupiter 的证号，预期整条错误映射被隔离。
2. 仅取 `event_type=award`、`review_state=source_checked`、型号已明确的行。样例 Jupiter 得两条、880 得一条。按 2026-12-01 截止时，河南成交不能提前出现。发布过滤还须检查正式审核及发布成员，本样例正式可答条数为零。
3. 对比结果只能给出名义场强相差 2.0 T。把孔径、单组图像结果或自测报告直接用于中国两机优劣、临床准确率或当前合规判断时，必须阻断并指向对应缺口。
4. 旧成果 `STAT-PRD-5T-MRI-SPEC` 保持冻结。新档案若在 `review_state` 为争议或待核时仍输出“现行有效”“全国多地已装机”或沿用 4650 万元，应判验收失败。
