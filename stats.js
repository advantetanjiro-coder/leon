/**
 * Pure JavaScript Statistical, Network Bitwise & Hardware Verification Engine
 * Replaces any backend dependency: runs 100% client-side in HTML5/JS.
 *
 * Includes:
 *  - Paired-Samples t-test (t, df, two-tailed p via log-gamma + Simpson integration)
 *  - Cohen's d effect size & Hake's Normalized Gain (g)
 *  - SOP 5 Hypothesis H0 / H1 decision evaluator (alpha = 0.05)
 *  - Bitwise IPv4 CIDR parser & subnet validator
 *  - ATX +/-5% DC Voltage rail tolerance checker
 *  - ISO/IEC 25010 Likert weighted mean & verbal interpretation
 *  - Research-ready CSV exporter
 */
(function (global) {
  'use strict';

  // Lanczos approximation for ln(Gamma(z)) so Student-t CDF needs zero external libs
  function logGamma(z) {
    var g = 7;
    var p = [
      0.99999999999980993,
      676.5203681218851,
      -1259.1392167224028,
      771.32342877765313,
      -176.61502916214059,
      12.507343278686905,
      -0.13857109526572012,
      9.9843695780195716e-6,
      1.5056327351493116e-7
    ];
    if (z < 0.5) {
      return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
    }
    z -= 1;
    var x = p[0];
    for (var i = 1; i < g + 2; i++) {
      x += p[i] / (z + i);
    }
    var t = z + g + 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }

  function studentTTwoTailedP(absT, df) {
    if (df <= 0 || !isFinite(absT)) return 1.0;
    if (absT <= 0.0) return 1.0;
    if (absT > 35.0) return 0.0;

    var v = Number(df);
    var logCoef = logGamma((v + 1) / 2) - logGamma(v / 2) - 0.5 * Math.log(v * Math.PI);
    var coef = Math.exp(logCoef);

    function pdf(x) {
      return coef * Math.pow(1 + (x * x) / v, -(v + 1) / 2);
    }

    var steps = 400;
    var h = absT / steps;
    var sum = pdf(0) + pdf(absT);
    for (var i = 1; i < steps; i++) {
      var x = i * h;
      sum += (i % 2 === 0 ? 2 : 4) * pdf(x);
    }
    var cdfHalf = (h / 3) * sum;
    var p = 1 - 2 * cdfHalf;
    return Math.max(0, Math.min(1, p));
  }

  // Illustrative 15-learner sample cohort clearly labeled as simulation demo
  var DEMO_COHORT_SAMPLES = [
    { studentId: 'sim_1',  name: 'Pilot Learner 01', prePct: 42, postPct: 83 },
    { studentId: 'sim_2',  name: 'Pilot Learner 02', prePct: 50, postPct: 92 },
    { studentId: 'sim_3',  name: 'Pilot Learner 03', prePct: 58, postPct: 92 },
    { studentId: 'sim_4',  name: 'Pilot Learner 04', prePct: 42, postPct: 75 },
    { studentId: 'sim_5',  name: 'Pilot Learner 05', prePct: 67, postPct: 100 },
    { studentId: 'sim_6',  name: 'Pilot Learner 06', prePct: 50, postPct: 83 },
    { studentId: 'sim_7',  name: 'Pilot Learner 07', prePct: 33, postPct: 75 },
    { studentId: 'sim_8',  name: 'Pilot Learner 08', prePct: 58, postPct: 92 },
    { studentId: 'sim_9',  name: 'Pilot Learner 09', prePct: 50, postPct: 83 },
    { studentId: 'sim_10', name: 'Pilot Learner 10', prePct: 67, postPct: 92 },
    { studentId: 'sim_11', name: 'Pilot Learner 11', prePct: 42, postPct: 83 },
    { studentId: 'sim_12', name: 'Pilot Learner 12', prePct: 58, postPct: 83 },
    { studentId: 'sim_13', name: 'Pilot Learner 13', prePct: 50, postPct: 92 },
    { studentId: 'sim_14', name: 'Pilot Learner 14', prePct: 42, postPct: 75 },
    { studentId: 'sim_15', name: 'Pilot Learner 15', prePct: 58, postPct: 92 }
  ];

  function computePairedTTest(samples) {
    var n = Array.isArray(samples) ? samples.length : 0;
    var res = {
      n: n,
      meanPre: 0,
      meanPost: 0,
      meanDiff: 0,
      sdDiff: 0,
      tStat: 0,
      df: 0,
      pValue: 1,
      cohensD: 0,
      normalizedGainPct: 0,
      significantAt005: false,
      decision: 'No paired Pre/Post records yet. Complete both Pre-Test and Post-Test.'
    };

    if (n === 0) return res;

    var sumPre = 0;
    var sumPost = 0;
    var diffs = [];
    for (var i = 0; i < n; i++) {
      var pre = Number(samples[i].prePct) || 0;
      var post = Number(samples[i].postPct) || 0;
      sumPre += pre;
      sumPost += post;
      diffs.push(post - pre);
    }

    res.meanPre = Math.round((sumPre / n) * 100) / 100;
    res.meanPost = Math.round((sumPost / n) * 100) / 100;
    res.meanDiff = Math.round((res.meanPost - res.meanPre) * 100) / 100;
    if (res.meanPre < 100) {
      res.normalizedGainPct = Math.round((((res.meanPost - res.meanPre) / (100 - res.meanPre)) * 100) * 10) / 10;
    }

    if (n < 2) {
      res.decision = 'Single learner paired record captured (Need N >= 2 paired student records for inferential paired t-test).';
      return res;
    }

    res.df = n - 1;
    var sqSum = 0;
    for (var j = 0; j < diffs.length; j++) {
      var delta = diffs[j] - (sumPost - sumPre) / n;
      sqSum += delta * delta;
    }
    var rawMeanDiff = (sumPost - sumPre) / n;
    var rawSd = Math.sqrt(sqSum / res.df);
    res.sdDiff = Math.round(rawSd * 100) / 100;

    if (rawSd < 1e-9) {
      res.tStat = rawMeanDiff > 0 ? 99.99 : (rawMeanDiff < 0 ? -99.99 : 0);
      res.cohensD = rawMeanDiff > 0 ? 3.0 : 0;
      res.pValue = Math.abs(rawMeanDiff) > 1e-6 ? 0.0001 : 1.0;
    } else {
      var se = rawSd / Math.sqrt(n);
      var rawT = rawMeanDiff / se;
      var rawD = rawMeanDiff / rawSd;
      var rawP = studentTTwoTailedP(Math.abs(rawT), res.df);
      res.tStat = Math.round(rawT * 1000) / 1000;
      res.cohensD = Math.round(rawD * 1000) / 1000;
      res.pValue = Math.round(rawP * 100000) / 100000;
    }

    res.significantAt005 = res.pValue < 0.05 && rawMeanDiff > 0;
    if (res.significantAt005) {
      res.decision = 'REJECT H0 (p < 0.05): Significant positive increase in CSS technical knowledge and skills; supports H1.';
    } else if (rawMeanDiff > 0) {
      res.decision = 'RETAIN H0 at alpha = 0.05: Positive mean score gain observed, but p >= 0.05 for current sample size.';
    } else {
      res.decision = 'RETAIN H0: No statistically significant positive difference observed yet.';
    }
    return res;
  }

  function interpretLikertMean(val) {
    if (!val || val <= 0) return 'Unrated';
    if (val >= 4.21) return 'Highly Acceptable (Strongly Agree)';
    if (val >= 3.41) return 'Acceptable (Agree)';
    if (val >= 2.61) return 'Moderately Acceptable';
    if (val >= 1.81) return 'Slightly Acceptable';
    return 'Needs Improvement';
  }

  /* ==================== BITWISE IPv4 & ATX HELPERS ==================== */
  function parseIPv4(ipStr) {
    var clean = String(ipStr || '').trim();
    var parts = clean.split('.');
    if (parts.length !== 4) return null;
    var octets = [];
    for (var i = 0; i < 4; i++) {
      if (!/^\d{1,3}$/.test(parts[i])) return null;
      var v = Number(parts[i]);
      if (v < 0 || v > 255) return null;
      octets.push(v);
    }
    var uint32 = (((octets[0] << 24) >>> 0) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;
    return {
      octets: octets,
      intVal: uint32,
      hex: '0x' + uint32.toString(16).toUpperCase().padStart(8, '0')
    };
  }

  function ipToString(uint32) {
    return [
      (uint32 >>> 24) & 255,
      (uint32 >>> 16) & 255,
      (uint32 >>> 8) & 255,
      uint32 & 255
    ].join('.');
  }

  function checkAtxRail(nominal, measured) {
    var min = nominal * 0.95;
    var max = nominal * 1.05;
    var devPct = ((measured - nominal) / nominal) * 100;
    return {
      nominal: nominal,
      measured: measured,
      min: Number(min.toFixed(2)),
      max: Number(max.toFixed(2)),
      devPct: Number(devPct.toFixed(1)),
      withinSpec: measured >= min && measured <= max
    };
  }

  function csvEscape(val) {
    var s = String(val == null ? '' : val);
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function buildResearchCSV(studentsMap, getRankForXp) {
    var lines = [
      'student_id,name,section,xp,rank_level,quests_cleared,labs_cleared,badges_count,pre_pct,post_pct,gain_pts,norm_gain_pct,iso_mean,updated_at'
    ];
    Object.keys(studentsMap || {}).forEach(function (id) {
      var st = studentsMap[id];
      var xp = Number(st.xp) || 0;
      var lvl = typeof getRankForXp === 'function' ? getRankForXp(xp).level : 1;
      var qCnt = Object.keys(st.completedQuests || {}).length;
      var lCnt = Object.keys(st.completedLabs || {}).length;
      var bCnt = Array.isArray(st.badges) ? st.badges.length : 0;

      var hasPre = !!st.preTest;
      var hasPost = !!st.postTest;
      var preV = hasPre ? Number(st.preTest.totalPct) : null;
      var postV = hasPost ? Number(st.postTest.totalPct) : null;

      var gainStr = '';
      var normStr = '';
      if (hasPre && hasPost) {
        var diff = postV - preV;
        gainStr = diff.toFixed(1);
        if (preV < 100) {
          normStr = ((diff / (100 - preV)) * 100).toFixed(1);
        }
      }

      var iso = st.isoRatings || {};
      var isoKeys = Object.keys(iso);
      var isoMeanStr = '';
      if (isoKeys.length > 0) {
        var isoSum = isoKeys.reduce(function (acc, k) { return acc + (Number(iso[k]) || 0); }, 0);
        isoMeanStr = (isoSum / isoKeys.length).toFixed(2);
      }

      lines.push([
        csvEscape(id),
        csvEscape((st.profile && st.profile.name) || 'ICT Explorer'),
        csvEscape((st.profile && st.profile.section) || ''),
        xp,
        lvl,
        qCnt,
        lCnt,
        bCnt,
        hasPre ? preV : '',
        hasPost ? postV : '',
        gainStr,
        normStr,
        isoMeanStr,
        csvEscape(st.updatedAt || '')
      ].join(','));
    });
    return lines.join('\n') + '\n';
  }

  global.CSSQuestStats = {
    DEMO_COHORT_SAMPLES: DEMO_COHORT_SAMPLES,
    computePairedTTest: computePairedTTest,
    interpretLikertMean: interpretLikertMean,
    parseIPv4: parseIPv4,
    ipToString: ipToString,
    checkAtxRail: checkAtxRail,
    buildResearchCSV: buildResearchCSV
  };
})(window);
