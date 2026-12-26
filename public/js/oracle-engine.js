(function () {
  "use strict";

  var data = window.IChingData;
  if (!data) return;

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function levelClass(level) {
    if (level === "上上" || level === "中上") return "good";
    if (level === "中下" || level === "下下") return "bad";
    return "mid";
  }

  function levelScore(level) {
    if (level === "上上") return 2;
    if (level === "中上") return 1;
    if (level === "中平") return 0;
    if (level === "中下") return -1;
    if (level === "下下") return -2;
    return 0;
  }

  // === 1. 问题语义识别（8大领域 + 4类提问意图） ===
  var DOMAIN_RULES = [
    {
      id: "study",
      label: "学业 / 考试",
      aspectKey: "career",
      kw: ["考研", "考公", "考试", "考证", "上岸", "高考", "中考", "论文", "答辩", "毕业", "绩点", "挂科", "留学", "保研", "申博", "学习", "学业", "学校", "复习", "成绩", "录取", "备考", "笔试"]
    },
    {
      id: "love",
      label: "感情 / 婚姻",
      aspectKey: "love",
      kw: ["复合", "恋爱", "感情", "分手", "表白", "喜欢", "对象", "脱单", "桃花", "婚姻", "结婚", "订婚", "离婚", "前任", "相亲", "暧昧", "追他", "追她", "爱人", "伴侣", "老公", "老婆", "男友", "女友", "缘分", "正缘", "吵架"]
    },
    {
      id: "wealth",
      label: "财运 / 投资",
      aspectKey: "wealth",
      kw: ["赚钱", "发财", "财运", "投资", "股票", "基金", "比特币", "炒股", "理财", "买房", "卖房", "房价", "加薪", "涨薪", "回款", "借钱", "债务", "贷款", "副业", "生意", "利润", "收入", "工资", "中奖", "亏损", "抄底", "止盈", "止损", "资金"]
    },
    {
      id: "career",
      label: "事业 / 求职",
      aspectKey: "career",
      kw: ["工作", "事业", "求职", "面试", "offer", "跳槽", "辞职", "离职", "升职", "晋升", "转正", "裁员", "创业", "项目", "老板", "领导", "同事", "入职", "换工作", "公司", "岗位", "职业", "发展", "业务", "终面", "复试", "实习"]
    },
    {
      id: "health",
      label: "健康 / 调养",
      aspectKey: "advice",
      kw: ["健康", "身体", "生病", "体检", "手术", "康复", "痊愈", "医院", "失眠", "焦虑", "情绪", "怀孕", "备孕", "病情", "头疼", "胃痛", "感冒", "调理", "睡眠", "平安"]
    },
    {
      id: "travel",
      label: "出行 / 迁徙",
      aspectKey: "advice",
      kw: ["出行", "旅游", "旅行", "出差", "搬家", "出国", "签证", "机票", "航班", "开车", "回家", "迁居", "行程", "远行", "异地", "定居", "买车"]
    },
    {
      id: "relation",
      label: "人际 / 合作",
      aspectKey: "love",
      kw: ["合作", "合伙", "谈判", "贵人", "朋友", "关系", "官司", "诉讼", "维权", "纠纷", "误会", "信任", "签约", "合同", "客户", "人脉", "家人", "父母", "沟通", "和好", "对手", "竞争"]
    },
    {
      id: "decision",
      label: "抉择 / 事务",
      aspectKey: "advice",
      kw: ["选择", "决定", "方案", "计划", "事情", "这件事", "此事", "去做", "买不买", "去不去", "做不做", "行不行", "成不成", "合适"]
    }
  ];

  function cleanQuestion(raw) {
    var s = String(raw || "").trim();
    s = s.replace(/\s+/g, " ");
    return s;
  }

  function extractSubject(q) {
    if (!q) return "";
    var s = q.replace(/[？?！!。，,、；;：:]+$/g, "").trim();
    if (s.length > 26) s = s.slice(0, 26) + "…";
    return s;
  }

  function analyzeQuestion(raw) {
    var q = cleanQuestion(raw);
    if (!q) {
      return {
        hasQuestion: false,
        raw: "",
        subject: "",
        domain: "general",
        domainLabel: "综合运势",
        aspectKey: "advice",
        intent: "open",
        intentLabel: "趋势解析",
        compareParts: null,
        keyword: ""
      };
    }

    var lower = q.toLowerCase();
    var matchedDomain = null;
    var matchedKw = "";
    for (var i = 0; i < DOMAIN_RULES.length; i++) {
      var rule = DOMAIN_RULES[i];
      for (var k = 0; k < rule.kw.length; k++) {
        var kw = rule.kw[k];
        if (lower.indexOf(kw.toLowerCase()) !== -1) {
          matchedDomain = rule;
          matchedKw = kw;
          break;
        }
      }
      if (matchedDomain) break;
    }

    var intent = "open";
    var intentLabel = "趋势解析";
    var compareParts = null;

    var cmpMatch = q.match(/(.{1,18}?)(?:还是|或者|二选一|选哪个|选哪一个)(.{1,18})/);
    if (cmpMatch && /还是|或者/.test(q)) {
      var p1 = cmpMatch[1].replace(/^(我应该|我该|要|是|选|去|买|做|在|看|问)/, "").trim();
      var p2 = cmpMatch[2].replace(/(比较好|更好|好一些|合适|呢|呀|啊|吗)+$/g, "").trim();
      if (p1 && p2) {
        intent = "compare";
        intentLabel = "两项权衡";
        compareParts = [p1, p2];
      }
    }

    if (intent === "open") {
      if (/(何时|什么时候|几时|多久|哪天|哪个月|快了吗|什么时候能|什么时候会)/.test(q)) {
        intent = "timing";
        intentLabel = "时机应期";
      } else if (/(要不要|能不能|该不该|行不行|成不成|会不会|可不可以|合适吗|靠谱吗|可以吗|能过吗|能上岸吗|能成吗|能买吗|去不去|买不买|做不做|好不好|对不对|值不值|有戏吗|有机会吗|顺利吗|适合吗|应该.*吗|能.*吗|会.*吗|可以.*吗)/.test(q) || /[吗？?]$/.test(q) && /(吗|否|呢)/.test(q)) {
        intent = "binary_choice";
        intentLabel = "可行判断";
      } else if (/(今年|明年|下个月|下周|这周|明天|近期|最近)/.test(q) && !/(怎么|如何|怎样|发展|运势)/.test(q)) {
        intent = "timing";
        intentLabel = "时机应期";
      }
    }

    return {
      hasQuestion: true,
      raw: q,
      subject: extractSubject(q),
      domain: matchedDomain ? matchedDomain.id : "general",
      domainLabel: matchedDomain ? matchedDomain.label : "综合运势",
      aspectKey: matchedDomain ? matchedDomain.aspectKey : "advice",
      intent: intent,
      intentLabel: intentLabel,
      compareParts: compareParts,
      keyword: matchedKw
    };
  }

  // === 2. 传统易理基础库（爻位、五行方位与节奏） ===
  var YAO_POS_INFO = [
    { name: "初爻", stage: "萌芽起步", yangMean: "根基初动、势头刚起，适合先把意图落实到第一步。", yinMean: "蓄势待发、条件未足，起步宜低调谨慎、先打基础。" },
    { name: "二爻", stage: "中正实操", yangMean: "刚健居中，具备实在的执行力与内部支撑。", yinMean: "柔顺得中，稳健配合与扎实积累最易见效。" },
    { name: "三爻", stage: "转折多惧", yangMean: "处内卦极点、刚而易躁，是风险与跃升并存的关口。", yinMean: "进退之际略显犹豫，宜反复核查细节再跨出。" },
    { name: "四爻", stage: "近外突破", yangMean: "刚踏入外局，需把握分寸、借力外部资源试探推进。", yinMean: "接近关键决策层或外部机遇，柔和顺势更易打开局面。" },
    { name: "五爻", stage: "核心主导", yangMean: "居尊得势，大局关键在于你的主见、格局与统筹。", yinMean: "重在协调凝聚、善用贤能与团队合力。" },
    { name: "上爻", stage: "收官极点", yangMean: "物极必反、势已到顶，宜收官落袋、防过度用力。", yinMean: "事态趋于尾声转换，顺势卸压、留白筹划下一局。" }
  ];

  var ELEMENT_META = {
    "金": { dir: "西 / 西北", season: "秋 / 申酉", rhythm: "果断收束、讲规则重效率", tone: "素白 / 金银" },
    "木": { dir: "东 / 东南", season: "春 / 寅卯", rhythm: "向上生长、循序舒展布局", tone: "青绿 / 原木" },
    "水": { dir: "正北", season: "冬 / 亥子", rhythm: "灵活流通、借势绕开硬阻", tone: "深蓝 / 玄黑" },
    "火": { dir: "正南", season: "夏 / 巳午", rhythm: "明快显露、重传播与热情", tone: "朱红 / 暖橙" },
    "土": { dir: "西南 / 东北 / 中", season: "四季末 / 辰戌丑未", rhythm: "厚重沉淀、稳扎稳打守盘", tone: "赭黄 / 暖棕" }
  };

  var DOMAIN_TIPS = {
    study: {
      good: "重点抓住高频考点与复盘闭环，保持稳定作息即可兑现实力。",
      mid: "当前基础不差，但临门效率与心态波动会影响发挥，建议拆解薄弱项逐个攻克。",
      bad: "暂时存在分心或方法偏差，别盲目熬夜硬拼，先调整复习结构与节奏。"
    },
    love: {
      good: "真诚表达比试探更有力量，适合主动制造轻松高质量的互动窗口。",
      mid: "彼此心里都有保留或顾虑，少用情绪反话试探，把核心诉求温和讲清楚。",
      bad: "情绪消耗与外界干扰偏重，此时强求承诺易适得其反，先给双方留出冷静空间。"
    },
    wealth: {
      good: "顺势而为有利可图，但仍须提前设定止盈线与仓位上限，别贪最后一波。",
      mid: "小有波动但总体可控，切忌听风追涨，优先看现金流安全与确定性。",
      bad: "暗风险大于短期收益，当下最划算的操作是管住手、护住本金、远离借贷杠杆。"
    },
    career: {
      good: "当下能见度与推进阻力比较好，适合主动争取关键任务、展示成果与谈条件。",
      mid: "机会有但伴随磨合与隐性考核，多做书面留痕与向上对齐，别只埋头苦干。",
      bad: "环境或资源暂不配合，贸然裸辞或硬刚风险大，先把筹码攒足再看下一步。"
    },
    health: {
      good: "整体气机顺畅，维持规律作息与适度活动，恢复速度会比预期理想。",
      mid: "属于亚健康拉锯期，睡眠与情绪是主要短板，宜做减法而非猛补。",
      bad: "身体已在提醒减速，勿硬扛忽略信号，必要时及时做专业检查与充分休养。"
    },
    travel: {
      good: "气场通达，按既定安排出发整体顺遂，提前核对证件与天气即可安心。",
      mid: "途中可能出现小插曲或行程微调，留出机动缓冲时间会从容许多。",
      bad: "变动与延误风险偏高，若非紧要可评估改期；若必行请做好备选交通与保险。"
    },
    relation: {
      good: "彼此容易达成共识，适合坦诚谈条件、促合作或修补先前的小隔阂。",
      mid: "各自站在不同立场看问题，先求同存异处理具体事项，避免争论输赢。",
      bad: "口舌与信任损耗偏重，重要承诺务必落到文字，别轻易替人担保或背锅。"
    },
    decision: {
      good: "整体顺风，若准备已大致到位，可果断定案并小步快速验证。",
      mid: "利弊交织，暂不适合「一把梭哈」，优先选可逆、试错成本低的方案。",
      bad: "信息尚不完整或条件未熟，当下按下暂停键、多核实一遍反而是上策。"
    },
    general: {
      good: "大势偏顺，适合趁势落实重点目标，同时留三分余地。",
      mid: "局势平中有变，稳住核心节奏、观察细节风向最为划算。",
      bad: "当下宜守不宜攻，收拢战线、护好根基，静待气机转暖。"
    }
  };

  function getDomainBucket(score) {
    if (score >= 1) return "good";
    if (score <= -1) return "bad";
    return "mid";
  }

  function getVerdictLabel(intent, score) {
    if (intent === "binary_choice") {
      if (score >= 2) return { text: "高度可行 · 宜果断推进", cls: "good" };
      if (score === 1) return { text: "倾向可行 · 稳步争取", cls: "good" };
      if (score === 0) return { text: "利弊参半 · 审慎试探", cls: "mid" };
      if (score === -1) return { text: "条件尚欠 · 先修再行", cls: "mid" };
      return { text: "阻力偏大 · 暂缓为宜", cls: "bad" };
    }
    if (intent === "compare") {
      if (score >= 1) return { text: "倾向顺势求新 · 外向布局", cls: "good" };
      if (score <= -1) return { text: "倾向稳守底盘 · 减险优先", cls: "bad" };
      return { text: "均衡权衡 · 优先低成本项", cls: "mid" };
    }
    if (intent === "timing") {
      if (score >= 1) return { text: "窗口渐近 · 宜提前就位", cls: "good" };
      if (score <= -1) return { text: "时机未到 · 忌急躁催进", cls: "bad" };
      return { text: "酝酿过渡 · 边走边看", cls: "mid" };
    }
    if (score >= 2) return { text: "上佳顺境 · 乘势而为", cls: "good" };
    if (score === 1) return { text: "稳中有升 · 积极布局", cls: "good" };
    if (score === 0) return { text: "平中有变 · 守中待机", cls: "mid" };
    if (score === -1) return { text: "承压调整 · 步步为营", cls: "mid" };
    return { text: "逆风蓄力 · 止损守成", cls: "bad" };
  }

  function buildTimingHint(score, elName) {
    var em = ELEMENT_META[elName] || ELEMENT_META["土"];
    if (score >= 1) {
      return "气机偏顺，适合在当下至近期主动落子推进；对应节奏以「" + em.rhythm + "」为佳（旺期参考：" + em.season + "）。";
    }
    if (score === 0) {
      return "尚处酝酿过渡期，宜先观察关键反馈再定大动作；节奏宜把握「" + em.rhythm + "」（参考节点：" + em.season + "）。";
    }
    return "当下易遇阻力或反复，急于求成反而延误；建议先沉淀调整，待外势转松再动（留意转机节令：" + em.season + "）。";
  }

  function buildDoDont(hexObj, domain, score) {
    var doList = [];
    var dontList = [];
    var dt = DOMAIN_TIPS[domain] || DOMAIN_TIPS.general;

    if (score >= 1) {
      doList.push("把握当下顺风期，把最核心的目标排在第一优先级落地");
      doList.push(dt.good);
      dontList.push("切忌盛极而忘形或忽略关键细节与风险备份");
      dontList.push("别因为开局顺就盲目加杠杆或过度承诺");
    } else if (score === 0) {
      doList.push("先做小范围验证或收集一手信息，再决定是否加码");
      doList.push(dt.mid);
      dontList.push("避免情绪化拍板，也别被外界催促打乱自身节奏");
      dontList.push("忌在条件未明朗时做不可逆的大额投入");
    } else {
      doList.push("立即收拢战线、复盘症结，优先保住本钱与核心状态");
      doList.push(dt.bad);
      dontList.push("切忌硬碰硬强推、赌气博弈或寄望运气侥幸翻盘");
      dontList.push("避免在低谷或信息混乱时做重大人生/资金决定");
    }
    if (hexObj && hexObj.advice) {
      doList.push("卦象总诀：" + hexObj.advice);
    }
    return { doList: doList, dontList: dontList };
  }

  function buildDirectSummary(qa, mainHex, chgHex, score, extraClause) {
    var dt = DOMAIN_TIPS[qa.domain] || DOMAIN_TIPS.general;
    var bucket = getDomainBucket(score);
    var domainTip = dt[bucket];

    if (!qa.hasQuestion) {
      return (
        "当前主象为<strong>【" + escHtml(mainHex.hex.name) + "】</strong>（" + escHtml(mainHex.upper.nature) + "上" + escHtml(mainHex.lower.nature) + "下），" +
        escHtml(mainHex.hex.meaning) +
        (extraClause ? " " + extraClause : "") +
        " 下次若在输入框写下具体所问（如「面试能否通过」「要不要跳槽」），可获得更贴合实境的针对性直断。"
      );
    }

    var qPrefix = "针对你所问的<strong>「" + escHtml(qa.subject) + "」</strong>（归属：<b>" + escHtml(qa.domainLabel) + "</b> · " + escHtml(qa.intentLabel) + "）：";

    if (qa.intent === "compare" && qa.compareParts) {
      var optA = escHtml(qa.compareParts[0]);
      var optB = escHtml(qa.compareParts[1]);
      var prefer = score >= 1
        ? "整体趋势偏向外卦<strong>【" + escHtml(mainHex.upper.name) + "·" + escHtml(mainHex.upper.nature) + "】</strong>所示的「" + optB + "」方向，顺势开拓空间更大，但前提是先保住基本盘。"
        : (score <= -1
          ? "当前外局阻力偏重，更偏向内卦<strong>【" + escHtml(mainHex.lower.name) + "·" + escHtml(mainHex.lower.nature) + "】</strong>所示的稳妥选项（「" + optA + "」），不宜为求新而承受过大风险。"
          : "两项各有利弊：内卦<strong>【" + escHtml(mainHex.lower.name) + "】</strong>代表「" + optA + "」的确定性，外卦<strong>【" + escHtml(mainHex.upper.name) + "】</strong>代表「" + optB + "」的新变量，建议用「试错成本更低、退路更宽」作为第一筛选尺。");
      return qPrefix + prefer + (extraClause ? " " + extraClause : "") + " " + domainTip;
    }

    if (qa.intent === "binary_choice") {
      var call = score >= 2
        ? "卦象气机非常通畅，<strong>方向明确可行</strong>，可以放手争取并主动落子。"
        : (score === 1
          ? "整体<strong>偏向可行</strong>，虽有局部小磨合，但主动推进回报偏正。"
          : (score === 0
            ? "目前处于<strong>五五开的观察窗口</strong>，直接硬推不如先小步试探看反馈。"
            : (score === -1
              ? "眼下<strong>条件尚未完全成熟</strong>，急着推进容易多走弯路，建议先补短板或微调方案。"
              : "当前阻力与隐患偏重，<strong>不建议现在强行推进</strong>，暂缓止损等待更好节点更稳妥。")));
      return qPrefix + call + (extraClause ? " " + extraClause : "") + " " + domainTip;
    }

    if (qa.intent === "timing") {
      var timeLead = score >= 1
        ? "节点正在向有利一侧靠拢，属于<strong>蓄力将成、宜提前准备接住机会</strong>的阶段。"
        : (score === 0
          ? "短期内大概率还要经历一段反复确认与协调期，<strong>不宜逼太紧</strong>。"
          : "当下明显未到最佳出手窗口，硬抢时机容易事倍功半，<strong>宜往后延一拍</strong>。");
      return qPrefix + timeLead + (extraClause ? " " + extraClause : "") + " " + domainTip;
    }

    return (
      qPrefix +
      "当下处境呈现<strong>【" + escHtml(mainHex.hex.name) + "】</strong>之象——" +
      escHtml(mainHex.hex.meaning) +
      (extraClause ? " " + extraClause : "") +
      " " + domainTip
    );
  }

  function renderTimelineHtml(mainHex, mutHex, chgHex, movingCount) {
    var thirdSub = movingCount > 0
      ? escHtml(chgHex.hex.name) + " · " + escHtml(chgHex.hex.level)
      : "静卦无变 · 守本象";
    var thirdDesc = movingCount > 0
      ? escHtml(chgHex.hex.meaning)
      : "六爻皆静，说明短期不会出现剧烈反转，走势基本延续本卦格局。";
    return (
      '<div class="o-stage-timeline">' +
      '  <div class="o-stage-node">' +
      '    <span class="o-stage-step">本卦 · 当下</span>' +
      '    <div class="o-stage-main">' + mainHex.hex.symbol + ' <b>' + escHtml(mainHex.hex.name) + '</b></div>' +
      '    <div class="o-stage-sub">' + escHtml(mainHex.upper.nature + mainHex.lower.nature) + ' · ' + escHtml(mainHex.hex.level) + '</div>' +
      '    <div class="o-stage-desc">' + escHtml(mainHex.hex.meaning) + '</div>' +
      '  </div>' +
      '  <div class="o-stage-arrow" aria-hidden="true">→</div>' +
      '  <div class="o-stage-node">' +
      '    <span class="o-stage-step">互卦 · 过程</span>' +
      '    <div class="o-stage-main">' + mutHex.hex.symbol + ' <b>' + escHtml(mutHex.hex.name) + '</b></div>' +
      '    <div class="o-stage-sub">' + escHtml(mutHex.upper.nature + mutHex.lower.nature) + ' · 暗藏脉络</div>' +
      '    <div class="o-stage-desc">中途易受「' + escHtml(mutHex.hex.short) + '」气场牵引：' + escHtml(mutHex.hex.meaning) + '</div>' +
      '  </div>' +
      '  <div class="o-stage-arrow" aria-hidden="true">→</div>' +
      '  <div class="o-stage-node">' +
      '    <span class="o-stage-step">变卦 · 结局</span>' +
      '    <div class="o-stage-main">' + (movingCount > 0 ? chgHex.hex.symbol : mainHex.hex.symbol) + ' <b>' + (movingCount > 0 ? escHtml(chgHex.hex.name) : "静卦守本") + '</b></div>' +
      '    <div class="o-stage-sub">' + thirdSub + '</div>' +
      '    <div class="o-stage-desc">' + thirdDesc + '</div>' +
      '  </div>' +
      '</div>'
    );
  }

  function renderDoDontHtml(dd) {
    var doItems = dd.doList.map(function (s) { return "<li>" + escHtml(s) + "</li>"; }).join("");
    var dontItems = dd.dontList.map(function (s) { return "<li>" + escHtml(s) + "</li>"; }).join("");
    return (
      '<div class="o-dodont">' +
      '  <div class="o-dodont-col do"><b>宜 · 行动抓手</b><ul>' + doItems + '</ul></div>' +
      '  <div class="o-dodont-col dont"><b>忌 · 避坑提醒</b><ul>' + dontItems + '</ul></div>' +
      '</div>'
    );
  }

  function renderAspectGridHtml(mainHex, chgHex, movingCount, qa, extraNote) {
    var keys = [
      { key: "career", title: "事业 / 学业", text: mainHex.hex.career },
      { key: "love", title: "感情 / 人际", text: mainHex.hex.love },
      { key: "wealth", title: "财运 / 时机", text: mainHex.hex.wealth },
      {
        key: "advice",
        title: "行动建议",
        text: mainHex.hex.advice + (movingCount > 0 ? "（后势留意转向【" + chgHex.hex.short + "】：" + chgHex.hex.advice + "）" : "")
      }
    ];
    var html = '<div class="o-grid">';
    for (var i = 0; i < keys.length; i++) {
      var item = keys[i];
      var isPrimary = qa.hasQuestion && qa.aspectKey === item.key;
      html +=
        '<div class="o-aspect' + (isPrimary ? " primary" : "") + '">' +
        '  <b>' + item.title + (isPrimary ? '<span class="o-primary-tag">重点关联</span>' : "") + '</b>' +
        escHtml(item.text) +
        (isPrimary && extraNote ? '<div class="o-aspect-note">' + escHtml(extraNote) + '</div>' : "") +
        '</div>';
    }
    html += "</div>";
    return html;
  }

  // === 3. 六爻深度解卦 ===
  function buildLiuyaoReading(mainHex, mutHex, chgHex, rows, question) {
    var qa = analyzeQuestion(question);
    var mainLines = mainHex.lines;
    var movingItems = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].moving) {
        var posInfo = YAO_POS_INFO[i];
        var val = rows[i].val;
        var yName = data.yaoName(i, val);
        // 阳位：初(0)、三(2)、五(4)；阴位：二(1)、四(3)、上(5)
        var isYangPos = (i % 2 === 0);
        var dangWei = (val === 1) === isYangPos;
        // 相应：初四(0,3)、二五(1,4)、三上(2,5)
        var partnerIdx = i < 3 ? i + 3 : i - 3;
        var zhengYing = mainLines[i] !== mainLines[partnerIdx];
        movingItems.push({
          idx: i,
          yName: yName,
          val: val,
          stage: posInfo.stage,
          mean: val === 1 ? posInfo.yangMean : posInfo.yinMean,
          dangWei: dangWei,
          zhengYing: zhengYing,
          partnerName: data.yaoName(partnerIdx, mainLines[partnerIdx])
        });
      }
    }

    var movingCount = movingItems.length;
    var mainScore = levelScore(mainHex.hex.level);
    var chgScore = levelScore(chgHex.hex.level);
    var combinedScore;
    if (movingCount === 0) combinedScore = mainScore;
    else if (movingCount <= 2) combinedScore = Math.round((mainScore * 0.65 + chgScore * 0.35));
    else if (movingCount <= 3) combinedScore = Math.round((mainScore * 0.5 + chgScore * 0.5));
    else combinedScore = Math.round((mainScore * 0.35 + chgScore * 0.65));

    var verdict = getVerdictLabel(qa.intent, combinedScore);
    var trendClause = "";
    if (movingCount === 0) {
      trendClause = "六爻安静无动，事态主由本卦定调，短期稳态延续。";
    } else if (chgScore > mainScore) {
      trendClause = "动变趋吉：由【" + escHtml(mainHex.hex.short) + "】转向【" + escHtml(chgHex.hex.short) + "】，先紧后松、后劲看涨。";
    } else if (chgScore < mainScore) {
      trendClause = "动变转慎：由【" + escHtml(mainHex.hex.short) + "】转向【" + escHtml(chgHex.hex.short) + "】，开局尚可但后段须防松懈或生变。";
    } else {
      trendClause = "本变同级：由【" + escHtml(mainHex.hex.short) + "】化【" + escHtml(chgHex.hex.short) + "】，主题转换但大势基本平稳。";
    }

    var directText = buildDirectSummary(qa, mainHex, chgHex, combinedScore, trendClause);
    var dd = buildDoDont(movingCount > 0 ? chgHex.hex : mainHex.hex, qa.domain, combinedScore);
    var em = ELEMENT_META[mainHex.upper.element] || ELEMENT_META["土"];
    var domainTip = (DOMAIN_TIPS[qa.domain] || DOMAIN_TIPS.general)[getDomainBucket(combinedScore)];

    var yaoListHtml = "";
    if (movingCount === 0) {
      yaoListHtml =
        '<div class="o-yao-list">' +
        '  <div class="o-yao-item quiet">' +
        '    <div class="o-yao-head"><b>六爻安静（无动爻）</b><span class="o-yao-badge">以本卦为主</span></div>' +
        '    <p>按朱熹古法，六爻皆静说明能量稳定、暂无人为或外界剧烈突变。重点吃透本卦【' + escHtml(mainHex.hex.name) + '】卦辞「' + escHtml(mainHex.hex.judgement) + '」即可。</p>' +
        '  </div>' +
        '</div>';
    } else {
      yaoListHtml = '<div class="o-yao-list">';
      for (var m = 0; m < movingItems.length; m++) {
        var mi = movingItems[m];
        var typeTag = mi.val === 1 ? "老阳动（阳→阴）" : "老阴动（阴→阳）";
        yaoListHtml +=
          '<div class="o-yao-item">' +
          '  <div class="o-yao-head">' +
          '    <b>' + escHtml(mi.yName) + ' · ' + escHtml(mi.stage) + '</b>' +
          '    <div class="o-yao-badges">' +
          '      <span class="o-yao-badge move">' + typeTag + '</span>' +
          '      <span class="o-yao-badge ' + (mi.dangWei ? "ok" : "warn") + '">' + (mi.dangWei ? "当位" : "不当位") + '</span>' +
          '      <span class="o-yao-badge ' + (mi.zhengYing ? "ok" : "muted") + '">' + (mi.zhengYing ? "与" + escHtml(mi.partnerName) + "正应" : "无正应") + '</span>' +
          '    </div>' +
          '  </div>' +
          '  <p>' + escHtml(mi.mean) + (mi.dangWei ? "（得位顺势，发挥较稳）" : "（位与质异，宜防用力过猛或节外生枝）") + (mi.zhengYing ? "；得外部呼应，可借力协作破局。" : "；外援偏弱，主要靠自己把控。") + '</p>' +
          '</div>';
      }
      yaoListHtml += "</div>";
    }

    var trigramPairHtml =
      '<div class="o-tiyong">' +
      '  <span>内卦（自身）：<b>' + escHtml(mainHex.lower.name) + '·' + escHtml(mainHex.lower.nature) + '（' + escHtml(mainHex.lower.desc) + '）</b></span>' +
      '  <span>×</span>' +
      '  <span>外卦（环境）：<b>' + escHtml(mainHex.upper.name) + '·' + escHtml(mainHex.upper.nature) + '（' + escHtml(mainHex.upper.desc) + '）</b></span>' +
      '</div>';

    var qTag = qa.hasQuestion
      ? '<div class="o-question-tag">所问：' + escHtml(qa.raw) + ' · <i>' + escHtml(qa.domainLabel) + ' / ' + escHtml(qa.intentLabel) + '</i></div>'
      : "";

    var metaHtml =
      '<div class="o-meta-row">' +
      '  <span class="o-meta-chip">有利方位：<b>' + escHtml(em.dir) + '</b></span>' +
      '  <span class="o-meta-chip">卦气五行：<b>' + escHtml(mainHex.upper.element) + '</b></span>' +
      '  <span class="o-meta-chip">调和色系：<b>' + escHtml(em.tone) + '</b></span>' +
      '</div>';

    return (
      '<div class="o-card o-result-card" id="lyResultCard">' +
      qTag +
      '  <div class="o-res-head">' +
      '    <div class="o-res-title">' + mainHex.hex.symbol + ' ' + escHtml(mainHex.hex.name) + (movingCount ? ' → ' + escHtml(chgHex.hex.short) : '') + '</div>' +
      '    <span class="o-level ' + levelClass(mainHex.hex.level) + '">' + escHtml(mainHex.hex.level) + '</span>' +
      '  </div>' +
      '  <div class="o-direct-box ' + verdict.cls + '">' +
      '    <div class="o-direct-head"><span class="o-direct-title">针对所问 · 核心直断</span><span class="o-verdict-pill ' + verdict.cls + '">' + escHtml(verdict.text) + '</span></div>' +
      '    <p>' + directText + '</p>' +
      '  </div>' +
      trigramPairHtml +
      renderTimelineHtml(mainHex, mutHex, chgHex, movingCount) +
      '  <div class="o-section-label">动爻精析（当位 · 正应）</div>' +
      yaoListHtml +
      '  <blockquote class="o-quote">卦辞：' + escHtml(mainHex.hex.judgement) + '<br>节奏参考：' + escHtml(buildTimingHint(combinedScore, mainHex.upper.element)) + '</blockquote>' +
      renderDoDontHtml(dd) +
      '  <div class="o-section-label">四维详断</div>' +
      renderAspectGridHtml(mainHex, chgHex, movingCount, qa, qa.hasQuestion ? ("切中你的「" + qa.domainLabel + "」诉求：" + domainTip) : "") +
      metaHtml +
      '</div>'
    );
  }

  // === 4. 梅花易数深度解卦 ===
  function buildMeihuaReading(r) {
    var qa = analyzeQuestion(r.question);
    var ti = r.ti;
    var yong = r.yong;
    var relMain = r.relMain;
    var relLowerMut = r.relLowerMut || r.relMut;
    var relUpperMut = r.relUpperMut || r.relMut;
    var relChg = r.relChg;

    var chgScore = levelScore(relChg.level);
    var mainScore = levelScore(relMain.level);
    var combinedScore = Math.round(mainScore * 0.35 + chgScore * 0.65);
    var verdict = getVerdictLabel(qa.intent, chgScore);

    var chainClause = "体卦【" + escHtml(ti.name) + "·" + escHtml(ti.element) + "】经历「<b>" + escHtml(relMain.type) + "</b>（当下）→ <b>" + escHtml(relLowerMut.type) + "</b>（前期）→ <b>" + escHtml(relUpperMut.type) + "</b>（转折）→ <b>" + escHtml(relChg.type) + "</b>（结局）」。";
    var directText = buildDirectSummary(qa, r.mainHex, r.chgHex, combinedScore, chainClause);

    var posInfo = YAO_POS_INFO[r.movingIdx] || YAO_POS_INFO[0];
    var movingYaoName = data.yaoName(r.movingIdx, r.mainHex.lines[r.movingIdx]);
    var movingDesc = r.mainHex.lines[r.movingIdx] === 1 ? posInfo.yangMean : posInfo.yinMean;

    var dd = buildDoDont(r.chgHex.hex, qa.domain, chgScore);
    var tiEm = ELEMENT_META[ti.element] || ELEMENT_META["土"];
    var domainTip = (DOMAIN_TIPS[qa.domain] || DOMAIN_TIPS.general)[getDomainBucket(chgScore)];

    var chainHtml =
      '<div class="o-yao-list">' +
      '  <div class="o-yao-item">' +
      '    <div class="o-yao-head"><b>体用生克全链推演</b><span class="o-yao-badge move">' + escHtml(ti.name) + '（' + escHtml(ti.element) + '）为体</span></div>' +
      '    <p>' +
      '      <b>① 本卦（起点）：</b>体对本用【' + escHtml(yong.name) + '·' + escHtml(yong.element) + '】为「' + escHtml(relMain.type) + '」——' + escHtml(relMain.summary) + '<br>' +
      '      <b>② 下互（前期过渡）：</b>偏向「' + escHtml(relLowerMut.type) + '」——' + escHtml(relLowerMut.summary) + '<br>' +
      '      <b>③ 上互（中后转折）：</b>偏向「' + escHtml(relUpperMut.type) + '」——' + escHtml(relUpperMut.summary) + '<br>' +
      '      <b>④ 变卦（最终结果）：</b>定格在「' + escHtml(relChg.type) + '」——' + escHtml(relChg.summary) +
      '    </p>' +
      '  </div>' +
      '  <div class="o-yao-item quiet">' +
      '    <div class="o-yao-head"><b>动爻解析：' + escHtml(movingYaoName) + ' · ' + escHtml(posInfo.stage) + '</b><span class="o-yao-badge ok">关键变量</span></div>' +
      '    <p>动爻落于第 ' + (r.movingIdx + 1) + ' 爻（' + (r.movingIdx < 3 ? "下卦动，故上为体、下为用" : "上卦动，故下为体、上为用") + '）：' + escHtml(movingDesc) + '</p>' +
      '  </div>' +
      '</div>';

    var qTag = qa.hasQuestion
      ? '<div class="o-question-tag">所问：' + escHtml(qa.raw) + ' · <i>' + escHtml(qa.domainLabel) + ' / ' + escHtml(qa.intentLabel) + '</i></div>'
      : "";

    var metaHtml =
      '<div class="o-meta-row">' +
      '  <span class="o-meta-chip">体卦五行：<b>' + escHtml(ti.element) + '</b></span>' +
      '  <span class="o-meta-chip">旺气方位：<b>' + escHtml(tiEm.dir) + '</b></span>' +
      '  <span class="o-meta-chip">旺势节令：<b>' + escHtml(tiEm.season) + '</b></span>' +
      '</div>';

    return (
      '<div class="o-card o-result-card" id="mhResultCard">' +
      qTag +
      '  <div class="o-res-head">' +
      '    <div class="o-res-title">' + r.mainHex.hex.symbol + ' ' + escHtml(r.mainHex.hex.name) + ' → ' + escHtml(r.chgHex.hex.short) + '</div>' +
      '    <span class="o-level ' + levelClass(relChg.level) + '">' + escHtml(relChg.badge) + '</span>' +
      '  </div>' +
      '  <div class="o-direct-box ' + verdict.cls + '">' +
      '    <div class="o-direct-head"><span class="o-direct-title">针对所问 · 体用直断</span><span class="o-verdict-pill ' + verdict.cls + '">' + escHtml(verdict.text) + '</span></div>' +
      '    <p>' + directText + '</p>' +
      '  </div>' +
      '  <div class="o-tiyong">' +
      '    <span>体卦：<b>' + escHtml(ti.name) + '（' + escHtml(ti.element) + '）</b></span>' +
      '    <span>·</span>' +
      '    <span>用卦：<b>' + escHtml(yong.name) + '（' + escHtml(yong.element) + '）</b></span>' +
      '    <span class="badge">' + escHtml(relMain.type) + ' → ' + escHtml(relUpperMut.type) + ' → ' + escHtml(relChg.type) + '</span>' +
      '  </div>' +
      renderTimelineHtml(r.mainHex, r.mutHex, r.chgHex, 1) +
      '  <div class="o-section-label">体用演进与动爻精解</div>' +
      chainHtml +
      '  <blockquote class="o-quote">起卦依据：' + r.basis + '<br>本卦卦辞：' + escHtml(r.mainHex.hex.judgement) + '<br>应期提示：' + escHtml(buildTimingHint(chgScore, ti.element)) + '</blockquote>' +
      renderDoDontHtml(dd) +
      '  <div class="o-section-label">四维详断</div>' +
      renderAspectGridHtml(r.mainHex, r.chgHex, 1, qa, qa.hasQuestion ? ("切中你的「" + qa.domainLabel + "」诉求：" + domainTip) : "") +
      metaHtml +
      '</div>'
    );
  }

  // === 5. 投圣杯深度解卦 ===
  function buildShengbeiReading(r) {
    var qa = analyzeQuestion(r.question);
    var title, level, cls, verdictText, directText, whyText, nextTip, dd;

    var qLead = qa.hasQuestion ? "针对你所求的<strong>「" + escHtml(qa.subject) + "」</strong>（" + escHtml(qa.domainLabel) + "）：" : "";

    if (r.type === "sheng") {
      if (r.tripleHit) {
        title = "三圣杯大吉！";
        level = "大吉 · 允准";
        cls = "good";
        verdictText = "三连获允 · 时机成熟";
        directText = qLead + "连续三掷皆得一平一凸，古称「三圣杯」，是掷筊中最高级别的确认信号。<strong>方向无误、时机已熟，可以安心全力推进。</strong>";
        whyText = "单次圣杯占概率 1/2，连续三次皆得圣杯仅 1/8；在民俗传统中视为心诚感应、前后一致，寓意内因与外缘同时到位。";
        nextTip = "不必再反复重掷消耗心神，把能量收回到现实行动清单里，按计划稳步落实即可。";
      } else {
        title = "圣杯（允杯）";
        level = "吉 · 可行";
        cls = "good";
        verdictText = "阴阳相合 · 应允可行";
        directText = qLead + "一平（阳）一凸（阴），阴阳相合，明确给出<strong>肯定与可行</strong>的信号。照当前方向踏实推进，成算偏高。";
        whyText = "「平」代表坦荡显露、「凸」代表稳固承载，两者各居其位，象征想法与现实条件之间存在良性呼应。";
        nextTip = qa.domain === "decision" || qa.intent === "binary_choice"
          ? "若为一般决定，这一杯即可落定；若涉及重大抉择或大额投入，可切至「三圣杯祈愿」再连掷两次确认。"
          : "按既定节奏推进，并在关键节点保留一层风险缓冲。";
      }
      dd = {
        doList: [
          "锁定当下明确的目标与第一步动作，尽快进入执行",
          (DOMAIN_TIPS[qa.domain] || DOMAIN_TIPS.general).good
        ],
        dontList: [
          "避免得允后又反复怀疑、频频重掷动摇判断",
          "别因心喜而跳过合同、预算或沟通中的必要核对"
        ]
      };
    } else if (r.type === "xiao") {
      title = "笑杯（两阳面）";
      level = "中平 · 暂缓";
      cls = "mid";
      verdictText = "微笑不语 · 再理清题意";
      directText = qLead + "两块木杯皆平面朝上，犹如微笑不语——<strong>并非否定，而是「现在还不好直接定死」</strong>，提示条件尚欠明确或你心里其实已有倾向。";
      whyText = "双阳面能量全浮在外、缺少阴面落地承载，常见于三种情形：① 提问太宽泛，缺少时间与具体选项；② 事情尚处变量阶段未定型；③ 当事人内心已经有了偏好，只是想找个确认。";
      nextTip = qa.hasQuestion
        ? "建议把「" + escHtml(qa.subject) + "」改写得更具体（加上明确时间范围与二选一方案，例如『本月底前去推进 X 是否合适？』），沉淀片刻后再诚心重掷。"
        : "先把所求之事浓缩为一个清晰、可回答「是/否」的具体问题，加上时间边界后再掷。";
      dd = {
        doList: [
          "把问题拆细、补齐关键信息与备选方案",
          (DOMAIN_TIPS[qa.domain] || DOMAIN_TIPS.general).mid
        ],
        dontList: [
          "忌情绪焦躁地连续狂掷直到出圣杯为止",
          "避免在信息明显不足时仓促拍板"
        ]
      };
    } else {
      title = "阴杯（怒杯）";
      level = "下 · 暂避";
      cls = "bad";
      verdictText = "双凸未允 · 止步复盘";
      directText = qLead + "两块木杯皆凸背朝上，代表<strong>当下阻力较重、条件并不配合，暂时不宜照原方案硬推</strong>。";
      whyText = "双阴面意味着能量向内收紧、现实层面的门暂未打开；此时强行推进，往往事倍功半甚至惹出额外损耗。";
      nextTip = "不要与「阴杯」较劲。先停下来检查方案中是否有被忽略的漏洞（时机、人选、成本或沟通方式）；等调整出更稳的新方案，或过一阵子再换角度请示。";
      dd = {
        doList: [
          "按下暂停键，复盘原计划里最薄弱的 1–2 个环节",
          (DOMAIN_TIPS[qa.domain] || DOMAIN_TIPS.general).bad
        ],
        dontList: [
          "切忌逆势硬刚、赌气下注或强求他人立刻答应",
          "避免因为一次阴杯就过度焦虑，它是在提醒你避开坑"
        ]
      };
    }

    var qTag = qa.hasQuestion
      ? '<div class="o-question-tag">所求：' + escHtml(qa.raw) + ' · <i>' + escHtml(qa.domainLabel) + ' / ' + escHtml(qa.intentLabel) + '</i></div>'
      : "";

    return (
      '<div class="o-card o-result-card">' +
      qTag +
      '  <div class="o-res-head">' +
      '    <div class="o-res-title">' + title + '</div>' +
      '    <span class="o-level ' + cls + '">' + level + '</span>' +
      '  </div>' +
      '  <div class="o-direct-box ' + cls + '">' +
      '    <div class="o-direct-head"><span class="o-direct-title">针对所求 · 圣意直断</span><span class="o-verdict-pill ' + cls + '">' + verdictText + '</span></div>' +
      '    <p>' + directText + '</p>' +
      '  </div>' +
      '  <div class="o-yao-list">' +
      '    <div class="o-yao-item quiet">' +
      '      <div class="o-yao-head"><b>为何得出此杯？</b><span class="o-yao-badge ' + (cls === "good" ? "ok" : (cls === "bad" ? "move" : "warn")) + '">' + escHtml(level) + '</span></div>' +
      '      <p>' + escHtml(whyText) + '</p>' +
      '    </div>' +
      '  </div>' +
      renderDoDontHtml(dd) +
      '  <div class="o-aspect primary"><b>下一步与问法建议<span class="o-primary-tag">实操提示</span></b>' + nextTip + '</div>' +
      '</div>'
    );
  }

  window.OracleEngine = {
    analyzeQuestion: analyzeQuestion,
    buildLiuyaoReading: buildLiuyaoReading,
    buildMeihuaReading: buildMeihuaReading,
    buildShengbeiReading: buildShengbeiReading
  };
})();
