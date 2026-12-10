/**
 * Pure JavaScript Multi-Student Persistent State & Research Telemetry Store.
 * Stores active student profiles, progress, Pre/Post test telemetry, and ISO/IEC 25010 ratings
 * cleanly in browser localStorage with zero backend dependencies.
 */
(function (global) {
  'use strict';

  var DB_KEY = 'cis_css_quest_db_v2';
  var LEGACY_STATE_KEY = 'cis_css_quest_state_v1';
  var ACTIVE_ID_KEY = 'cis_css_student_id_v1';

  var RANKS = [
    { level: 1, minXp: 0,    title: 'Apprentice Technician' },
    { level: 2, minXp: 150,  title: 'Hardware Initiate' },
    { level: 3, minXp: 350,  title: 'Network Ranger' },
    { level: 4, minXp: 650,  title: 'Server Sentinel' },
    { level: 5, minXp: 1000, title: 'Systems Diagnostician' },
    { level: 6, minXp: 1450, title: 'CSS NC II Grandmaster' }
  ];

  function nowTimestamp() {
    var d = new Date();
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  function createDefaultState(studentId) {
    return {
      studentId: studentId || 'default_explorer',
      profile: {
        name: 'ICT Explorer',
        section: 'Calamba Integrated School · ICT Track',
        avatar: 'CIS'
      },
      settings: {
        theme: 'dark',
        sound: true,
        unlockAll: false,
        demoCohort: false
      },
      xp: 0,
      hintTokens: 3,
      streak: 0,
      completedQuests: {},
      completedLabs: {},
      masteredGuides: {},
      worldCollectibles: {},
      inspectedProps: {},
      badges: [],
      preTest: null,
      postTest: null,
      isoRatings: {},
      updatedAt: nowTimestamp()
    };
  }

  function sanitizeStudent(raw, studentId) {
    var base = createDefaultState(studentId);
    if (!raw || typeof raw !== 'object') return base;
    var merged = Object.assign(base, raw);
    merged.studentId = studentId || raw.studentId || 'default_explorer';
    merged.profile = Object.assign(createDefaultState().profile, raw.profile || {});
    merged.settings = Object.assign(createDefaultState().settings, raw.settings || {});
    merged.completedQuests = raw.completedQuests || {};
    merged.completedLabs = raw.completedLabs || {};
    merged.masteredGuides = raw.masteredGuides || {};
    merged.worldCollectibles = raw.worldCollectibles || {};
    merged.inspectedProps = raw.inspectedProps || {};
    merged.badges = Array.isArray(raw.badges) ? raw.badges.slice() : [];
    merged.isoRatings = raw.isoRatings || {};
    merged.xp = Math.max(0, Number(raw.xp) || 0);
    merged.hintTokens = Math.max(0, raw.hintTokens === undefined ? 3 : Number(raw.hintTokens) || 0);
    return merged;
  }

  function computeRankForXp(xpVal) {
    var xp = Math.max(0, Number(xpVal) || 0);
    var current = RANKS[0];
    var next = RANKS[1];
    for (var i = 0; i < RANKS.length; i++) {
      if (xp >= RANKS[i].minXp) {
        current = RANKS[i];
        next = RANKS[i + 1] || null;
      }
    }
    var pct = 100;
    if (next) {
      pct = Math.min(100, Math.max(0, Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100)));
    }
    return {
      level: current.level,
      title: current.title,
      xp: xp,
      nextXp: next ? next.minXp : current.minXp,
      progressPct: pct
    };
  }

  function ensureActiveId() {
    try {
      var id = global.localStorage.getItem(ACTIVE_ID_KEY);
      if (!id) {
        id = 'cis_' + Math.random().toString(36).slice(2, 10);
        global.localStorage.setItem(ACTIVE_ID_KEY, id);
      }
      return id.replace(/[^a-zA-Z0-9_-]/g, '') || 'default_explorer';
    } catch (e) {
      return 'default_explorer';
    }
  }

  var Store = {
    studentId: ensureActiveId(),
    studentsDb: {},
    state: createDefaultState('default_explorer'),

    _readDb: function () {
      try {
        var raw = global.localStorage.getItem(DB_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && parsed.students) {
            return parsed.students;
          }
        }
        // Migrate legacy single-session storage if present
        var legacy = global.localStorage.getItem(LEGACY_STATE_KEY + '_' + this.studentId) ||
                     global.localStorage.getItem(LEGACY_STATE_KEY);
        if (legacy) {
          var map = {};
          map[this.studentId] = sanitizeStudent(JSON.parse(legacy), this.studentId);
          return map;
        }
      } catch (e) {}
      return {};
    },

    _writeDb: function () {
      try {
        this.state.studentId = this.studentId;
        this.state.updatedAt = nowTimestamp();
        this.studentsDb[this.studentId] = sanitizeStudent(this.state, this.studentId);
        global.localStorage.setItem(DB_KEY, JSON.stringify({ students: this.studentsDb }));
        global.localStorage.setItem(LEGACY_STATE_KEY + '_' + this.studentId, JSON.stringify(this.state));
        global.localStorage.setItem(LEGACY_STATE_KEY, JSON.stringify(this.state));
      } catch (e) {}
    },

    setStudentId: function (newId) {
      var clean = String(newId || '').replace(/[^a-zA-Z0-9_-]/g, '') || 'default_explorer';
      this.studentId = clean;
      try {
        global.localStorage.setItem(ACTIVE_ID_KEY, clean);
      } catch (e) {}
      if (this.studentsDb[clean]) {
        this.state = sanitizeStudent(this.studentsDb[clean], clean);
      } else {
        this.state = createDefaultState(clean);
        this.studentsDb[clean] = this.state;
      }
      this._writeDb();
      return clean;
    },

    load: function () {
      this.studentsDb = this._readDb();
      if (!this.studentsDb[this.studentId]) {
        this.studentsDb[this.studentId] = createDefaultState(this.studentId);
      }
      this.state = sanitizeStudent(this.studentsDb[this.studentId], this.studentId);
      this._writeDb();
      return this.state;
    },

    save: function () {
      this._writeDb();
    },

    reset: function () {
      this.state = createDefaultState(this.studentId);
      this._writeDb();
      return this.state;
    },

    getRankInfo: function () {
      return computeRankForXp(this.state.xp);
    },

    getRankForXp: computeRankForXp,

    addXp: function (amount) {
      var before = this.getRankInfo().level;
      this.state.xp += Math.max(0, amount);
      var after = this.getRankInfo().level;
      this.save();
      return { leveledUp: after > before, newLevel: after };
    },

    unlockBadge: function (badgeId) {
      if (this.state.badges.indexOf(badgeId) === -1) {
        this.state.badges.push(badgeId);
        this.save();
        return true;
      }
      return false;
    },

    getAllStudentsList: function () {
      var list = [];
      var db = this.studentsDb || {};
      Object.keys(db).forEach(function (id) {
        var st = sanitizeStudent(db[id], id);
        var rk = computeRankForXp(st.xp);
        list.push({
          studentId: id,
          name: st.profile.name || 'ICT Explorer',
          section: st.profile.section || 'Calamba Integrated School · ICT Track',
          avatar: st.profile.avatar || 'CIS',
          xp: st.xp,
          level: rk.level,
          rankTitle: rk.title,
          questsCleared: Object.keys(st.completedQuests || {}).length,
          labsCleared: Object.keys(st.completedLabs || {}).length,
          badgesCount: (st.badges || []).length,
          prePct: st.preTest ? st.preTest.totalPct : null,
          postPct: st.postTest ? st.postTest.totalPct : null,
          updatedAt: st.updatedAt || ''
        });
      });
      list.sort(function (a, b) {
        if (b.xp !== a.xp) return b.xp - a.xp;
        return b.questsCleared - a.questsCleared;
      });
      return list;
    },

    getPairedSamples: function () {
      var samples = [];
      var db = this.studentsDb || {};
      Object.keys(db).forEach(function (id) {
        var st = db[id];
        if (st && st.preTest && st.postTest) {
          samples.push({
            studentId: id,
            name: (st.profile && st.profile.name) || 'ICT Explorer',
            prePct: Number(st.preTest.totalPct) || 0,
            postPct: Number(st.postTest.totalPct) || 0
          });
        }
      });
      return samples;
    },

    exportJson: function () {
      return JSON.stringify({
        activeStudentId: this.studentId,
        student: this.state,
        allStudents: this.studentsDb
      }, null, 2);
    },

    exportCsv: function () {
      if (global.CSSQuestStats && typeof global.CSSQuestStats.buildResearchCSV === 'function') {
        return global.CSSQuestStats.buildResearchCSV(this.studentsDb, computeRankForXp);
      }
      return '';
    }
  };

  global.CSSQuestStore = Store;
})(window);
