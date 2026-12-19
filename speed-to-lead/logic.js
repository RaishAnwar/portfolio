/* Speed-to-Lead demo engine — pure, testable, no network, no real messaging.
   Fictional/synthetic data only. Not affiliated with GoHighLevel. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SpeedToLead = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var STAGES = ['New', 'Acknowledged', 'Contacted', 'Qualified', 'Booked'];
  var FOLLOWUPS = [
    { day: 0, label: 'Day 0 — same-day nudge', text: function (l) { return 'Hi ' + first(l.name) + ', still happy to help with ' + l.service + '. Want me to hold a slot this week? — Northwind (fictional demo)'; } },
    { day: 1, label: 'Day 1 — gentle check-in', text: function (l) { return 'Hi ' + first(l.name) + ', checking in on your ' + l.service + ' request. Reply with a good time and we will confirm. — Northwind (fictional demo)'; } },
    { day: 3, label: 'Day 3 — final follow-up', text: function (l) { return 'Hi ' + first(l.name) + ', last note from us on ' + l.service + '. Reply YES and we will pick it up, or ignore and we will close this out. — Northwind (fictional demo)'; } }
  ];
  function first(n) { return String(n || 'there').trim().split(/\s+/)[0] || 'there'; }
  function normalizePhone(p) { var d = String(p || '').replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d; }
  function normalizeEmail(e) { return String(e || '').trim().toLowerCase(); }
  function createState() { return { leads: [], log: [], seq: 0, clockDay: 0, stats: { submitted: 0, deduped: 0, acks: 0, followupsSent: 0, followupsStopped: 0, missedCallTexts: 0 } }; }
  function pushLog(s, kind, msg) { s.log.unshift({ day: s.clockDay, kind: kind, msg: msg }); }
  function findDuplicate(s, phone, email) {
    var np = normalizePhone(phone), ne = normalizeEmail(email);
    return s.leads.find(function (l) { return (np && normalizePhone(l.phone) === np) || (ne && normalizeEmail(l.email) === ne); }) || null;
  }
  function ackText(l) { return 'Hi ' + first(l.name) + ', thanks for contacting Northwind Home Services (fictional demo business). We received your ' + l.service + ' request and will reply shortly. Reply here anytime.'; }
  function addLead(s, input) {
    input = input || {};
    var name = String(input.name || '').trim(), phone = String(input.phone || '').trim(), email = normalizeEmail(input.email);
    if (!name) return { ok: false, error: 'Name is required.' };
    if (!normalizePhone(phone) && !email) return { ok: false, error: 'Add a phone or an email so dedupe has a key.' };
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'That email does not look valid.' };
    s.stats.submitted++;
    var dup = findDuplicate(s, phone, email);
    if (dup) {
      s.stats.deduped++; dup.touches = (dup.touches || 1) + 1; dup.lastSource = input.source || dup.source;
      pushLog(s, 'dedupe', 'Duplicate detected for ' + dup.name + ' (same phone/email) — merged into existing lead #' + dup.id + '. No second acknowledgement sequence started.');
      return { ok: true, deduped: true, lead: dup };
    }
    var lead = { id: ++s.seq, name: name, phone: phone, email: email, service: String(input.service || 'a service visit').trim() || 'a service visit',
      source: input.source || 'Website form', stage: 'Acknowledged', createdDay: s.clockDay, replied: false, touches: 1,
      ackSeconds: 4, ack: '', schedule: FOLLOWUPS.map(function (f) { return { day: s.clockDay + f.day, offset: f.day, label: f.label, status: 'scheduled' }; }) };
    lead.ack = ackText(lead); s.stats.acks++; s.leads.unshift(lead);
    pushLog(s, 'ack', 'New lead ' + lead.name + ' (' + lead.source + ') → instant acknowledgement sent in ' + lead.ackSeconds + 's (simulated). Pipeline: New → Acknowledged.');
    pushLog(s, 'schedule', 'Follow-ups scheduled for ' + lead.name + ': Day 0, Day 1, Day 3 — each stops automatically if they reply.');
    return { ok: true, deduped: false, lead: lead };
  }
  function processDue(s) {
    var sent = [];
    s.leads.forEach(function (l) {
      l.schedule.forEach(function (item) {
        if (item.status !== 'scheduled' || item.day > s.clockDay) return;
        if (l.replied || l.stage === 'Booked') { item.status = 'stopped'; s.stats.followupsStopped++; pushLog(s, 'stopped', item.label + ' for ' + l.name + ' stopped — ' + (l.replied ? 'they already replied.' : 'already booked.')); return; }
        item.status = 'sent'; item.text = FOLLOWUPS[item.offset === 0 ? 0 : item.offset === 1 ? 1 : 2].text(l);
        s.stats.followupsSent++; sent.push({ lead: l, item: item });
        pushLog(s, 'followup', item.label + ' sent to ' + l.name + ' (simulated): "' + item.text + '"');
      });
    });
    return sent;
  }
  function advanceClock(s, days) { s.clockDay += Math.max(0, days | 0); pushLog(s, 'clock', 'Simulated clock advanced to Day ' + s.clockDay + '.'); return processDue(s); }
  function recordReply(s, id, text) {
    var l = s.leads.find(function (x) { return x.id === id; }); if (!l) return { ok: false, error: 'Lead not found.' };
    if (l.replied) return { ok: true, lead: l, already: true };
    l.replied = true; l.replyText = text || 'Thanks — tomorrow morning works for me.';
    if (STAGES.indexOf(l.stage) < STAGES.indexOf('Contacted')) l.stage = 'Contacted';
    var stopped = 0;
    l.schedule.forEach(function (i) { if (i.status === 'scheduled') { i.status = 'stopped'; stopped++; s.stats.followupsStopped++; } });
    pushLog(s, 'reply', l.name + ' replied: "' + l.replyText + '" → pipeline moved to ' + l.stage + '; ' + stopped + ' pending follow-up(s) stopped. No more automated nudges.');
    return { ok: true, lead: l, stopped: stopped };
  }
  function missedCall(s, input) {
    input = input || {}; var phone = String(input.phone || '').trim();
    if (!normalizePhone(phone)) return { ok: false, error: 'A caller number is needed for the simulated text-back.' };
    var existing = findDuplicate(s, phone, '');
    var lead = existing;
    if (!lead) { var r = addLead(s, { name: input.name || 'Missed caller', phone: phone, email: '', service: input.service || 'a callback', source: 'Missed call' }); lead = r.lead; }
    var text = 'Sorry we missed your call — this is Northwind Home Services (fictional demo). Reply here and we will help. [SIMULATED missed-call text-back — no real SMS was sent]';
    lead.missedCallText = text; s.stats.missedCallTexts++;
    pushLog(s, 'missed-call', 'Missed call from ' + phone + ' → text-back sent (SIMULATED, labelled): "' + text + '"');
    return { ok: true, lead: lead, text: text, simulated: true, existing: !!existing };
  }
  function moveStage(s, id, stage) {
    var l = s.leads.find(function (x) { return x.id === id; }); if (!l) return { ok: false, error: 'Lead not found.' };
    if (STAGES.indexOf(stage) === -1) return { ok: false, error: 'Unknown stage: ' + stage };
    var from = l.stage; l.stage = stage;
    if (stage === 'Booked') l.schedule.forEach(function (i) { if (i.status === 'scheduled') { i.status = 'stopped'; s.stats.followupsStopped++; } });
    pushLog(s, 'stage', l.name + ': ' + from + ' → ' + stage + (stage === 'Booked' ? ' — pending follow-ups stopped.' : '.'));
    return { ok: true, lead: l };
  }
  return { STAGES: STAGES, FOLLOWUPS: FOLLOWUPS, createState: createState, addLead: addLead, advanceClock: advanceClock, processDue: processDue, recordReply: recordReply, missedCall: missedCall, moveStage: moveStage, normalizePhone: normalizePhone, normalizeEmail: normalizeEmail, findDuplicate: findDuplicate };
});
