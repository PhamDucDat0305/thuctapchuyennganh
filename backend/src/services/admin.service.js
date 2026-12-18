const repository = require('../repositories/admin.repository');
function fail(message, status = 400) { const error = new Error(message); error.status = status; throw error; }
function id(value, label) { if (!/^[1-9]\d*$/.test(String(value))) fail(`Mã ${label} không hợp lệ`); return String(value); }
function reason(value) { const result = typeof value === 'string' ? value.trim() : ''; if (!result || result.length > 500) fail('Lý do bắt buộc, tối đa 500 ký tự'); return result; }
function page(query) { const current = Math.max(1, Math.min(100000, Number.parseInt(query.page, 10) || 1)); const limit = Math.max(1, Math.min(100, Number.parseInt(query.limit, 10) || 25)); return { page: current, limit }; }
function common(req) { return { user: req.user, ip: req.ip, ...page(req.query), q: typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '' }; }
async function overview(req) { return repository.overview(req.user, req.ip); }
async function users(req) { const params = common(req); params.role = ['candidate', 'employer', 'admin'].includes(req.query.role) ? req.query.role : ''; return repository.listUsers(params); }
async function jobs(req) { return repository.listJobs(common(req)); }
async function companies(req) { return repository.listCompanies(common(req)); }
function auditDate(value, endOfDay = false) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Ngày lọc nhật ký không hợp lệ');
  const calendarDate = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== value) fail('Ngày lọc nhật ký không hợp lệ');
  const date = new Date(`${value}T00:00:00+07:00`);
  return new Date(date.getTime() + (endOfDay ? 24 * 60 * 60 * 1000 : 0));
}
async function auditLogs(req) {
  const params = common(req);
  const actions = [
    'user.lock', 'user.unlock', 'job.hidden', 'job.visible',
    'company.suspended', 'company.active', 'job_report.reviewing',
    'job_report.resolved', 'job_report.dismissed',
  ];
  params.action = actions.includes(req.query.action) ? req.query.action : '';
  params.from = auditDate(typeof req.query.from === 'string' ? req.query.from : '');
  params.to = auditDate(typeof req.query.to === 'string' ? req.query.to : '', true);
  if (params.from && params.to && params.from >= params.to) fail('Khoảng thời gian lọc không hợp lệ');
  return repository.listAuditLogs(params);
}
async function reports(req) { const status = ['new', 'reviewing', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : null; return repository.listReports(req.user, req.ip, status); }
async function lockUser(req) {
  const targetId = id(req.params.id, 'tài khoản'); if (targetId === String(req.user.id)) fail('Không thể tự khóa tài khoản Admin đang đăng nhập');
  if (typeof req.body?.locked !== 'boolean') fail('locked phải là true hoặc false');
  const result = await repository.lockUser({ id: targetId, locked: req.body.locked, adminId: req.user.id, ip: req.ip, reason: reason(req.body.reason) });
  if (result === 'missing') fail('Không tìm thấy tài khoản', 404); if (result === 'admin') fail('Không thể khóa tài khoản Admin');
  return { ok: true, locked: req.body.locked, unchanged: result === 'unchanged' };
}
async function visibility(req) {
  const targetId = id(req.params.id, 'tin'); const why = reason(req.body?.reason); const value = req.body?.visibility;
  if (!['visible', 'hidden'].includes(value)) fail('visibility không hợp lệ');
  const result = await repository.updateJobVisibility({ id: targetId, visibility: value, adminId: req.user.id, ip: req.ip, reason: why });
  if (result === 'missing') fail('Không tìm thấy tin tuyển dụng', 404); return { ok: true, visibility: value, unchanged: result === 'unchanged' };
}
async function companyStatus(req) {
  const targetId = id(req.params.id, 'công ty'); const why = reason(req.body?.reason); const value = req.body?.status;
  if (!['active', 'suspended'].includes(value)) fail('status không hợp lệ');
  const result = await repository.updateCompanyStatus({ id: targetId, status: value, adminId: req.user.id, ip: req.ip, reason: why });
  if (result === 'missing') fail('Không tìm thấy công ty', 404); return { ok: true, status: value, unchanged: result === 'unchanged' };
}
async function updateReport(req) {
  const targetId = id(req.params.id, 'phản ánh'); const status = req.body?.status;
  if (!['reviewing', 'resolved', 'dismissed'].includes(status)) fail('Trạng thái xử lý không hợp lệ');
  const note = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : ''; if (note.length > 1000) fail('Ghi chú tối đa 1.000 ký tự');
  const result = await repository.updateReport({ id: targetId, status, note, adminId: req.user.id, ip: req.ip });
  if (!result) fail('Không tìm thấy phản ánh', 404);
  return { ok: true, status, unchanged: result === 'unchanged' };
}
module.exports = { overview, users, jobs, companies, auditLogs, reports, lockUser, visibility, companyStatus, updateReport };
