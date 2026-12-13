# 六类指标如何跨境扩展

[查看逐项施工表 indicators.csv](indicators.csv) · [准入与身份](01-identity.md) · [海外准入](02-admission.md) · [产品试点](../02-product/README.md) · [问答](../03-agent/README.md)

**优先交付可核对的样本链。** “四地都有同一列”不能证明可比。将境内 33 项扩展到三个境外辖区，得 99 个待决单元。按当前建议，23 个可以尝试同口径比较，44 个仅并列事实，20 个存在来源缺口，12 个属于中国特定制度。数字描述设计决策，不代表数据覆盖率。中国是参照口径，也需核验来源和覆盖。

| 范围 | 先做什么 | 通过条件 |
|---|---|---|
| A · 01、05、06、09、10、37 | 以磁共振为单一品类，分辖区选公开档案，拆出角色、型号、准入对象、标识、参数与标准 | 每地至少一份原件可以回查，逐字段标注公开、缺失或冲突。缺 DI 可以保留技术资料。没有证据时不要求四地凑齐同一型号 |
| B · 07、13、14、16、24、28、38 | 处理一次跨境采购拒挂、一个同一并表范围的两期年报、一个指南版本、一次官方年报对账与一个共同商品范围 | 同人复跑结果一致，第二人可从原件重算。任一分母缺失时答复缩小范围，保留原因 |
| C · 其余 20 项 | 从实际研究问题选下一条管线。优先可复用的 04/36 研究证据或 25 项目线索 | 有决策问题、稳定来源、样张与责任人后再排期。11/12/26/27 只维护中国制度对象 |

波次指新增国际化工作。保留一期既有境内工作台及其更新，境内 02/03 等不因波次 C 停更。各波次均不承诺全量覆盖。

## 1　开发据此读表

- `indicator_id` 为**文本**，同 [system-v3.ts 的 seq](../../../apps/web/src/content/system-v3.ts)。共 6 簇、14 组、33 项，沿用 01–38，缺 17、18、31、33、34。04 采用仓库展示名，旧名中的连接号作为别名。早期八簇规格的“21 注册证”应按语义归入 01，现行 21 代表检验检测机构。保留早期规格的版本、证据和隔离方法。
- `v12_codes` 复用仓库映射，竖线分隔。16、20、28、29、30、32 尚无映射。13 与 14 共享 ENT-086，不能按工程码反查唯一业务序号。[实际特别审查样本](../../../data/registrations/special_reviews.json) 有 `v3_seq=02` 与 `indicator_id=INN-029`，接入时将前者映射到本表的 `indicator_id`，后者保留为 `legacy_indicator_id`。矩阵用 `unmapped` 标记无旧码的指标，读入时转为空数组。禁止就地重写旧字段。35 优先核验专利局公开记录，授权库只作线索。
- `CN`、`cn_frequency`、`cn_phase` 复用目录的境内来源、建议更新节奏、一期范围。标记一期不保证已上线或已全量。境外列是候选资料，`*_level` 表达与境内问题的关系。**H** 仅指经过转换及样本核验后，特定字段可以比较。**P** 限并列，本地名称、单位与统计方法分别展示。**G** 尚无已核实的等价证据，允许保存检索线索。**N** 该中国制度在本题中不适用。G/N 均不填零，不入排名。不得凭 H 自动比较境外两地。
- `source_object` 是建议逻辑对象，`grain` 是一行含义。建议唯一约束为 `(jurisdiction, source_system, source_object, business_key_suffix 所列各列)`。按列建键，勿拼字符串。缺必要键先隔离到批次暂存区，待可靠来源键确认后才分配 `source_record_id`。表中行号仅限文内明细定位，必须绑定本版文件，改版重建对应。事实键与原始来源键分开，`source_object` 是本表的事实类型，不替代原始文件的 `object_type`。16 斜杠间两对象分别建表。整表只给**事实粒度**，跨来源去重、身份桥接另见身份方案。
- 每次比较保存 `comparison_id`、`indicator_id`、两侧来源、研究总体、指标定义、辖区和时期、币种与单位、分类及映射版、覆盖率分母、排除项、复核人和 `release_id`。比较条件缺一项就降级为并列或缺数。G/N 转为 P/H 必须新增一条审定记录。

## 2　五类扩展的具体算法

### 产品 · 从公示到装机之间缺什么

07 存 `notice_id, lot, buyer, supplier, award_date, published_on, amount_raw, currency, quantity, tax_basis, service_months, configuration, model_text`。采购人、经销商与制造商分角色。合同总额、已承诺金额、单价分别建字段。仅在数量明确、同配置同税口径且服务可拆时比较单价。08 分许可、安装、验收和启用。院方启用材料可证明该时点已有设备，未记载安装日期时不能推算安装日。

**真实回放**　[北海道大学 3 T 设备落札公告](https://www.jetro.go.jp/gov_procurement/national/articles/384874/2026031101230163.html)第⑤至⑦项给出 2026-02-06 决标、株式会社常光、528000000 JPY，公示日为 2026-03-11。金额保留为公告成交金额。正文未明确制造商、型号和台数。预期结果为 07 记录一条，`product_id=null`、`quantity=null`、`unit_price=null`，08 无新增。即使检索命中同为 3 T 的 `mdl-umr-880`，也只能出现在品类检索结果。不得与国内 5 T 项目计算价差。

### 企业与机构 · 先确定谁的账

09/10 记录 `org_id, role, site_id, valid_from, valid_to, access_id`。以源中角色聚合，保留无法消歧的场所。13 按样本版先筛上市状态和器械业务，再按法人合并证券，集团合计消除并表重复。14/16 记录报表原币、单位倍数、会计期间起止、合并范围、地域定义、原始标签、重述版本及页表锚点。16 的销售地区、客户所在地、子公司所在地分别编码，境外以该发行人报告定义为准。

算例为合成数据。同一发行人同期间地域附注对外收入 30，合并对外收入 120，单位与口径一致时境外占比为 25%。下一期仅有欧洲收入 32，且未说明其余境外区域，保留欧洲金额，境外占比为空，禁止计算趋势。若 14 缺数，38 海关出口不能补分母。19–22 将机构与资质、专业范围、依托关系分开，试验登记站点只进入 04 的参与方。

### 政策与监管 · 可以检索到哪一层

23/24 保留 `issuing_body, legal_level, document_no, revision, clause_path, applies_to, effective_from, end_date, supersedes`，条款命中先筛适用地域、用途和生效期。25 保存预算、获批额、实际拨付三个口径。28 同屏显示官方值、平台同口径重算值、差额与解释。若平台只收精选样本，显示样本条数并禁算差额。29 的海外个案证据与年度公报分表，只保留经许可的统计粒度，不采个人识别字段。30 保存行业分类版本与调查总体，32 保存支付范围与定价依据，两者都无法倒推型号成交价。

### 知识产权与标准 · 从检索线索到可引用结论

35 同一申请号下分公开、授权与状态变更，另建专利族标识。欧洲专利局体系与欧盟地域不同，成员国生效范围另核。36 用 DOI 或 PMID 对照去重，按研究地点或作者机构分别统计，冻结检索式、检索日及分配法。若按作者机构国家分数计数，同一篇跨三个国家各计 1/3，汇总前去重国家。37 分列版次、修订、引用依据、实施日、撤销日和适用范围。FDA 认可、欧盟协调标准引用、日本标准目录分列。型号符合性需单独报告或声明。全文未授权只存书目信息和许可范围内的位置索引。

### 贸易 · 用共同商品篮子做可复算样本

保留 [一期 HS8 及批次表](../../../apps/api/migrations/0002_trade_schema.sql) 和 [发布逻辑](../../../apps/api/src/trade.ts)。另设境外事实与按年映射表，增加报告方、伙伴、区内外、原税则版与码、HS6、整机或零件、币种、估价方式和修订批次。先固定 HS 版本，再判断 HS6 下是否混入非目标产品。只有各地细分项能完整还原同一范围才比较。混合码无法拆分时单列宽口径或共同剔除，禁按数量或金额臆分。保留剔除清单及可计算的金额覆盖率。

欧盟整体选固定成员构成的区外流。中国对美出口与美国自华进口用于镜像核对，禁止相加。伙伴集中度按同一报告方、流向、期次、篮子计算，各伙伴份额平方求和。合成例中 60、40 两个完整伙伴金额得到 HHI 0.52，若 40 为匿名合并的“其他”，不得报精确 HHI。总计行、贸易方式分组、伙伴分组分别核算，不能纵向叠加。

## 3　更新、发布与验收

日或周检查准入增量，月核对成交公告、指南与贸易修订，年报披露期按周检索更正件，标准遇替代公告立即重评。以来源可用周期为准。每批登记授权范围、源版本、抓取时间、摘要、解析器版本、原文位置、去重数量、覆盖与失败原因。重复导入不增加业务事实。来源中断时保留上一已发布版及截止日。新版本漏行先标记待复核，明确撤回证据到达后才改状态。

| 验收输入 | 必须看到的结果 |
|---|---|
| 同公示批次两产品、同证多包装 | 不按批次吞行，不按包装增证 |
| 13 与 14 共用工程码、16 无旧码 | 三个业务编号独立可检索，无伪造旧码 |
| 日本 3 T 公告重复导入，和一个真实型号一起查询 | 品类成交只计一条，型号成交及装机均无新增 |
| 指南草案转正式、标准被替代 | 新发布版按生效时点取值，旧报告引用保持可复现 |
| 伙伴合计差异或年报口径冲突 | 隔离对应比较单元，页面和问答同样禁用排名，其他单元照常发布 |

先在域表核验，再按 [0010](../../../apps/api/migrations/0010_v2_statistics_entities.sql) 的目录和成果契约发布。现有关系三元组无法表达多份证据和适用期，保留独立证据关联并投影可见关系。不得把 [0011](../../../apps/api/migrations/0011_reg_special_and_udi.sql) 的境内审评与 UDI 明细整份复制进目录。每份成果保留统计版本到发布快照与 `evidence_id` 的映射。比较错误时撤回该比较视图并回指上一批准版本，保留历史引用和纠正说明。

## 4　原始资料入口与试采顺序

2026-12-13 核对的候选入口及样张。此处验证的是公开对象与字段方向，未做批量接入、服务稳定性测试或转载授权确认。入口有检索限制时按批准的下载方式取样。先在来源台账记录访问条件、允许保存及公开的字段、下载周期和覆盖范围，再排自动采集。中国原始凭据由境内适配器维护，优先回到[药监查询说明](https://datasearch.nmpa.gov.cn/datasearch/search-help.html)、[政府采购成交公告示例](https://www.ccgp.gov.cn/cggg/zygg/cjgg/202610/t20261029_27587215.htm)、[上交所定期报告](https://www.sse.com.cn/disclosure/listedinfo/periodic/index.shtml)、[全国标准信息公共服务平台](https://std.samr.gov.cn/)和[海关查询入口](https://online.customs.gov.cn/ocportal/mySearch/)。

| 业务编号 | 美国 | 欧盟 | 日本 |
|---|---|---|---|
| 01、05、06、09、10 | [FDA 各路径](https://www.fda.gov/medical-devices/device-advice-comprehensive-regulatory-assistance/medical-device-databases) · [场所和列名](https://www.accessdata.fda.gov/scripts/cdrh/cfdOCS/cfRL/rl.cfm) · [GUDID](https://accessgudid.nlm.nih.gov/about-gudid) | [EUDAMED 各模块与覆盖](https://health.ec.europa.eu/medical-devices-eudamed/overview_en) | [电子添文](https://www.pmda.go.jp/PmdaSearch/kikiSearch) · [审查概要](https://www.pmda.go.jp/review-services/drug-reviews/review-information/devices/0057.html) |
| 02、03 | [Breakthrough](https://www.fda.gov/medical-devices/how-study-and-market-your-device/breakthrough-devices-program) | 留缺 | [指定品目](https://www.pmda.go.jp/review-services/drug-reviews/0003.html) · [优先审查文件示例](https://www.mhlw.go.jp/web/t_doc?dataId=00tc9968&dataType=1&pageNo=1) |
| 04 | [ClinicalTrials.gov API](https://clinicaltrials.gov/data-about-studies/learn-about-api) | [WHO ICTRP](https://www.who.int/tools/clinical-trials-registry-platform/the-ictrp-search-portal) 仅研究样本 | [厚劳省试验入口](https://www.mhlw.go.jp/stf/newpage_20871.html) |
| 07 | [USAspending](https://www.usaspending.gov/search) | [TED 数据结构](https://docs.ted.europa.eu/ODS/latest/querying/notice_data.html) | [JETRO](https://www.jetro.go.jp/gov_procurement.html) 先核公告类型与可检索期 |
| 13–16 | [SEC 原报](https://www.sec.gov/edgar/search/) · [报表 API](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) | [ESMA 格式说明](https://www.esma.europa.eu/sites/default/files/library/esma32-60-254_esef_reporting_manual.pdf) · [成员国存储机制 OAM 背景](https://www.esma.europa.eu/sites/default/files/library/2015/11/10_791c.pdf)，开工另核具体国家名单和原件 | [EDINET 接口说明](https://disclosure2dl.edinet-fsa.go.jp/guide/static/disclosure/download/ESE140206.pdf) |
| 21 | [ASCA 认可实验室](https://www.fda.gov/medical-devices/division-standards-and-conformity-assessment/asca-accredited-testing-laboratories) | 留缺 | 留缺 |
| 23、24 | [Federal Register](https://www.govinfo.gov/help/fr) · [FDA 指南](https://www.fda.gov/medical-devices/device-advice-comprehensive-regulatory-assistance/guidance-documents-medical-devices-and-radiation-emitting-products) | [EUR-Lex](https://eur-lex.europa.eu/) · [MDCG](https://health.ec.europa.eu/medical-devices-sector/new-regulations/guidance-mdcg-endorsed-documents-and-other-guidance_en) | [e-Gov](https://laws.e-gov.go.jp/law/335AC0000000145) · [PMDA 基准](https://www.std.pmda.go.jp/scripts/stdDB/refetc/stdDB_refetc_info_sinfo.cgi) |
| 25 | [NIH RePORTER](https://api.reporter.nih.gov/) | [CORDIS 项目字段示例](https://cordis.europa.eu/project/id/616496) | [AMEDfind](https://amedfind.amed.go.jp/amed/) |
| 28、29 | [MDUFA](https://www.fda.gov/industry/medical-device-user-fee-amendments-mdufa-fees/mdufa-reports) · [MAUDE 局限](https://www.fda.gov/medical-devices/mandatory-reporting-requirements-manufacturers-importers-and-device-user-facilities/about-manufacturer-and-user-facility-device-experience-maude-database) | [公告机构调查样例](https://health.ec.europa.eu/latest-updates/notified-bodies-survey-certifications-and-applications-2026-03-26_en)，仅 28 | [审查统计](https://www.pmda.go.jp/files/000281691.pdf#page=40) · [疑似故障报告](https://www.pmda.go.jp/safety/info-services/devices/0090.html) |
| 30、32 | [AIES](https://www.census.gov/data/developers/data-sets/aies.html) · [CMS 支付范围](https://www.cms.gov/cms-guide-medical-technology-companies-and-other-interested-parties/coverage/medicare-coverage-items-and-services) | [Eurostat SBS](https://ec.europa.eu/eurostat/databrowser/view/sbs_sc_ovwn21/default/table?lang=en)，仅 30 | [生产统计样表](https://www.e-stat.go.jp/stat-search/files?layout=dataset&stat_infid=000040489934) · [材料价格修订样例](https://www.mhlw.go.jp/content/12404000/001774303.pdf) |
| 37 | [FDA 认可标准](https://www.accessdata.fda.gov/scrIpts/cdrh/cfdocs/cfStandards/search.cfm) | [协调标准引用](https://health.ec.europa.eu/medical-devices-topics-interest/harmonised-standards_en) | [JIS 检索](https://www.jisc.go.jp/app/jis/general/GnrJISSearch.html) |
| 38 | [USITC DataWeb](https://dataweb.usitc.gov/index.html) | [Eurostat Comext](https://ec.europa.eu/eurostat/en/web/international-trade-in-goods/database) | [日本海关统计码](https://www.customs.go.jp/toukei/sankou/code/code_e.htm) |

35 用 [EPO Espacenet](https://www.epo.org/en/searching-for-patents/technical/espacenet) 跨局检索，再回到各局核验法律状态。36 用 [PubMed](https://pubmed.ncbi.nlm.nih.gov/about/) 固定相同检索条件，国内增补中文文献的结果单列。38 用 [UN Comtrade](https://comtradeplus.un.org/TradeFlow?CommodityCodes=ALL) 对同一流向做独立复核，禁止把同一统计流的二次发布计入合计。
