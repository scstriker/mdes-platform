# 02 · 中美欧日准入数据试点

**第一张交付表列出四地可查到的记录及其覆盖范围。** 先回答“有哪些证据、对应哪款产品、发生了什么”，等起止事件、计数对象和公开范围都能对齐后再做比较。四地不设“全球获批总数”字段。下文为 2026-12-13 核对后的设计，未执行生产导入。

## 用现成磁共振样本检验设计

| 证据 | 可写入的事实 | 必须保留的限制 |
|---|---|---|
| [国内 UDI 样本](../../../data/registrations/mri_udi.json)和[审评样本](../../../data/registrations/special_reviews.json) | Jupiter 对应国械注准20223061141、DI `06971576830336`。880 对应国械注准20213060700、DI `06971576830268` | 此处是仓库快照。两条关联必须独立，仍须在生产采集时重新核验对应官方详情 |
| [器审中心 CQZ2200057 第 4、11 页](https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4) | 中方型号 uMR Jupiter、5 T、适用范围所列体重条件为大于 20 kg。另有创新审查受理号 CQTS2100202 | 受理号、创新程序号和注册证号分字段。第 4 页支持多通道描述，不能单凭此页认定具体发射通道数。审评建议日期不填作批准日 |
| FDA [K233673](https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfPMN/pmn.cfm?ID=K233673) 与 [K250246](https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=K250246) | 两条申请名均为 uMR Jupiter，决定字段均为 SESE。检索库决定日分别为 2024-04-26、2025-08-05 | 两件 510(k) 决定。不能当两款新品，不能认定是中国型号的两个包装 |
| [K233673 文件第 4–5 页](https://www.accessdata.fda.gov/cdrh_docs/pdf23/K233673.pdf#page=4)和 [K250246 文件第 5–6、8–9 页](https://www.accessdata.fda.gov/cdrh_docs/pdf25/K250246.pdf#page=5) | 后者列前者为对比器械，列 K234154、K240540 为参考器械。后者描述 5 T、60 cm、8 通道发射，并列明线圈、序列等变更 | 记录对比、参考和变更范围。不能沿对比关系把前者的对比器械 uMR Omega 归并到 Jupiter，不能把美国配置倒填中方档案 |
| [AccessGUDID 美国标识](https://accessgudid.nlm.nih.gov/devices/06971576830435) | 官方检索索引可见第 3 版主 DI `06971576830435` 同时列出上述两个 K 号。建议建两条关联，保留版本号和公开记录键 | 此次详情页直接回读受限，列作待重取线索。入正式库前从官方数据包复核，不能用该 DI 覆盖国内 DI |
| [PMDA 电子添文第 1 页](https://www.pmda.go.jp/PmdaSearch/kikiDetail/ResultDataSetPDF/820990_307AIBZX00035000_A_01_01#page=1) | `307AIBZX00035000` 为 uMR **Ultra** 的认证号，JMDN 为 `37654000` | 同品牌同品类的反例。2026 年 1 月是添文编制月份。该记录既不证明 Jupiter 在日本取得认证，也不证明其未取得认证 |

本轮未取得足以确认 Jupiter 的欧方型号与证书范围的证据，欧方单元格显示“尚无已核验关联”。不得为四栏齐全而以其他型号或同企业证书代填。

### 两份官方来源也会彼此矛盾

K250246 的检索库收件日为 2025-01-27，决定日为 2025-08-05。[同号 PDF 首页](https://www.accessdata.fda.gov/cdrh_docs/pdf25/K250246.pdf#page=1)却印着 2024-08-05，Received 为 2025-07-08。后者还可能对应补件材料。必须分别存 `database_received_date`、`database_decision_date`、`letter_received_date`、`letter_date`。该例显示“按 FDA 检索库决定日列示，函件日期待核”。保留 SE 决定事实，禁止自动纠正原文年份，争议未决前排除周期统计。K233673 的函件收件日期同样不同于数据库，不能把函件日期与数据库日期混算。

## 对接人员需要实现的字段映射

[主键与关系通则](01-identity.md)适用于所有行。下表左侧为外部字段或原件标签，右侧为拟建语义，不能把页面标签当成稳定 API 字段。每条决定均保留原文状态、路径内规范状态、原始日期和对应证据。

| 来源与粒度 | 业务键及字段转换 | 允许计入的统计 |
|---|---|---|
| CN 注册／备案 | 路径＋签发方命名空间＋完整 `reg_no`。创新／优先项目另用通道＋受理号。仅有批次号时加清单内稳定项目号，无号暂存。申请人、注册人分角色 | 首次注册、变更、延续、备案、注销分项。公示、审评、批准按项目状态切片。仅有公示不得推算受理日 |
| US 510(k) | `k_number` 标识一次申报，`device_name` 作来源名称，`applicant` 作申请人，`decision_code` 与说明并存，`date_received`、`decision_date` 作库内时间 | 明确 SE 才计 cleared。Summary 和 Statement 区分，缺少公开摘要不补写技术参数 |
| US PMA／De Novo | `pma_number` 和明确的原始件标志或 `supplement_number` 构成键，补充件指向母件。De Novo 用 DEN 号。保留决定、补充原因及有效的撤回文件 | 原始批准、补充决定、De Novo granted 分开。撤回申请与撤回已生效批准分别处理 |
| US 场所与 GUDID | 注册号加财年标识年度登记，单存场所、运营者和列名。GUDID 用 Public Device Record Key 识别来源，Public Version Number 标版，Primary DI 配发码方，逐条解析 Premarket Submission | 登记、列名、标识发布各自计数。无申报号保留原因或未知，不补造决定 |
| EU 主体与器械 | Actor ID/SRN 连到监管角色。发码方与 Basic UDI-DI 标识法规分组，发码方与 UDI-DI 标识器械或包装。保留 MDR／IVDR、风险类别、EMDN 版本和器械状态 | 分组、器械、包装分别统计。旧制记录若仅有 EUDAMED DI／ID，保留独立类型。不得强造 Basic UDI-DI |
| EU 证书 | 公告机构编号＋证书号标识证书，按制度、类型、制造商核查冲突。纸面修订号与数据库版本号分列，按证据连接多个分组。SSCP／SSP 按文件、版本、语言及章节关联 | 首发、修改、暂停、恢复、撤销等分事件。无须公告机构参与的情形与数据未覆盖分列。无证书查询结果不能推出违规或未准入 |
| JP 承認、認証、届出 | 制度＋路径＋完整编号。保留 `販売名`、`一般的名称`、JMDN、风险类别、申请类别。製造販売業者、外国制造场所、選任主体、登録認証機関分角色 | 大臣承认、第三方认证、届出分别统计。部分 Class III 可认证，按记录认路径。另记承继、整理、取消，不把添文修订当新认证 |
| JP 添文与审查报告 | 文件编号、修订版、语言联合标版。逐个提取品目号，文档与品目双向多对多。结构原理、使用目的、企业答复、审查结论逐段留证 | 和历留原值、转换规则和日期精度。年月不补 1 日。保存期、耐用期、场所注册有效期均不写入产品批准到期日 |

**采集入口和复核依据**

- **中国**按[条例第十三、二十一、二十二条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2023/art_70607fc4160041a383e68ff6bfb2826f.html)区分备案、注册、变更与延续。衔接[一期来源清单](../../../data/registrations/source_docs.json)，证件、通道、UDI、审评原文各自保留。
- **美国**先核 [510(k) 字段](https://open.fda.gov/apis/device/510k/searchable-fields/)及决定函，再扩展到 [PMA 字段](https://open.fda.gov/apis/device/pma/searchable-fields/)、[De Novo](https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/denovo.cfm)、[GUDID 版本说明](https://www.fda.gov/medical-devices/global-unique-device-identification-database-gudid/gudid-enhancements-and-fixes)和[登记与列名边界](https://www.fda.gov/medical-devices/consumers-medical-devices/are-there-fda-registered-or-fda-certified-medical-devices-how-do-i-know-what-fda-approved)。不同公开库未覆盖的拒绝与撤回不能补为零。
- **欧盟**[四模块启用说明](https://health.ec.europa.eu/medical-devices-eudamed/overview_en)所列 2026-05-28 是强制使用节点，不能推导历史数据已完整公开。[欧委会说明](https://health.ec.europa.eu/medical-devices-eudamed/udidevices-registration_en)可核模块范围。[生产门户](https://webgate.ec.europa.eu/eudamed/landing-page)关于预生成公开 CSV／JSON 压缩包的检索线索尚待核验。先试下载、比对字段和覆盖期，再确定增量方式。调研中的逐条 UDI 检索参数只作历史线索。[技术字典](https://webgate.ec.europa.eu/eudamed-help/en/documentation/technical-documentation.html)涵盖的数据可能多于公开下载。另查[角色](https://health.ec.europa.eu/system/files/2022-03/md_actor_module_q-a_en.pdf#page=3)、[标识分组](https://health.ec.europa.eu/document/download/add107c5-0ca8-45d3-b049-63bb84c4ce31_en?filename=md_faq_udi_en.pdf#page=2)、[证书模块](https://health.ec.europa.eu/medical-devices-eudamed/notified-bodies-and-certificates-module_en)与 [MDR 第 52、56 条](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32017R0745)。不依赖未文档化的页面接口。
- **日本**从[年度承认清单](https://www.pmda.go.jp/review-services/drug-reviews/review-information/devices/0018.html)和[累计认证清单](https://www.pmda.go.jp/review-services/drug-reviews/about-reviews/devices/0026.html)发现当期文件。承认须分别核新、改良、后发等分表。参见[路径分类](https://www.pmda.go.jp/files/000273985.pdf#page=18)及[电子添文多品目规则](https://www.mhlw.go.jp/web/t_doc?dataId=00tc8975&dataType=1&pageNo=1)。届出先做有官方证据的样本，整体覆盖率未知。

## 怎么比较，哪些数字必须留空

| 研究问题 | 分子和范围 | 暂缓显示的条件 |
|---|---|---|
| 当年发生多少件决定 | 同法域、同路径、同对象粒度，按决定日落年，按已核 `event_id` 去重。分开报原始决定和补充决定 | 将签证数、UDI 数、备案数加总成获批数。或年份只有文件发布日期 |
| 截止某日有多少在册对象 | 仅对具有状态依据的路径，在指定 `release_id` 内回放生效事件，按 `access_id` 去重。列明有效、暂停、失效、未知 | 只有历史决定、未核到状态覆盖，或把欧盟机构证书状态当作所有型号的在售状态 |
| 同类设备跨区重合多少 | 固定类别、窗口和证据门槛。A 地已核型号中在 B 地也有已核关联的型号数，除以 A 地有合格证据且已解析到型号的去重数。另列未解析对象和双方覆盖范围 | 任一侧缺少覆盖说明、分母为零，或把已核样本重合率外推为市场渗透率 |
| 有多久 | 同一来源同一路径，决定日减收件日，按自然日，报告有效样本数、排除数与原因，样本允许时报告中位数和四分位数 | 缺日、逆序、争议日期或不同计时规则。按[美国计时说明](https://www.fda.gov/medical-devices/premarket-notification-510k/510k-submission-process)，自然日差不能称为扣除补件停钟后的 FDA Days |

**示例。** 仅用上述两个 K 号，按检索库日期可列两件 SE 决定。K233673 的数据库收件日 2023-11-16 至决定日 2024-04-26 相差 162 个自然日。K250246 函件日期异常，排除 1 件。显示 1 条可核算明细，不发“美国平均审批时间”，也不与中方公示至批准间隔排名。

## 增量入库、发布和撤回

1. **登记批次。** 记录来源、查询参数或文件名、覆盖起止、完整性声明、文件哈希、授权范围、采集时间和解析器版本。首期离线处理，按来源发布节奏检查更新。可下载全包的按包做差异。有可靠更新游标的回扫上一发布周期并定期全量对账。保留本期失败清单，失败不推进游标。
2. **分清三种变化。** 同键同哈希只记录再次观察。内容更正追加来源版本并替代错误断言。真实法律状态变化新增事件，依赖来源原生事件号或 `access_id + 事件类型 + 生效时间精度和值 + 官方修订号或序次`。键不足以区分同日两件事时暂停归并。多份证据可支持同一事件，撤回证据不等于撤销准入。
3. **重算状态。** 以业务生效日排序，迟到事件从该日重算。同日相反事件无权威顺序时标待核。来源失联、分页减少、条目消失只改覆盖标志。已明示暂停的证书即使未到期也保留暂停。明示恢复后新快照才恢复。过期和撤销分列。
4. **发布。** 先在独立暂存数据集核验关系、哈希、证据定位、语言、日期精度和计数。批次全部行须能解释为新增、更新、重复或隔离。未识别字段变化影响主键、状态或范围时冻结对应数据集。通过后写只读版本，按[贸易版本方案](../../../apps/api/migrations/0005_trade_publish_cas.sql)的并发控制思路有条件切换发布指针，失败沿用上一版。证据链、查询与导出绑定同一 `release_id`。
5. **回退。** 数据误发则指回上一版，保留事故版本和影响清单。监管撤销则正常发布新事件，绝不回滚掉历史决定。发出更正标记，旧成果按原版回放，新问答引用更正版本。

**验收顺序**先冻结国内基准，再用真实 K 号复核一对多、日期冲突和证据定位，再加日本异型反例与欧方证书状态演练。保持[一期接口](../../API.md)兼容。运行[回放清单](admission-cases.json)时每条预期同步对照原始记录、产品详情、指标汇总和问答。任何一处把候选写为同款、数据缺失写为零或证据重复计数均阻断该批发布。
