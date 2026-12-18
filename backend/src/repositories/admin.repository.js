const { Op, QueryTypes, Transaction } = require('sequelize');
const { sequelize, User, Job, Company, Application, AdminAuditLog, JobReport } = require('../models');

function searchWhere(q, fields) {
  const text = String(q || '').replace(/[\[%_]/g, (c) => `[${c}]`);
  if (!text) return {};
  return { [Op.or]: fields.map((field) => ({ [field]: { [Op.like]: `%${text}%` } })) };
}

async function overview(user, ip) {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [candidates, employers, admins, activeJobs, applications, newUsersThisWeek,
    hiddenJobs, suspendedCompanies, newJobReports] = await Promise.all([
    User.count({ where: { role: 'candidate', status: 'active', adminLocked: false } }),
    User.count({ where: { role: 'employer', status: 'active', adminLocked: false } }),
    User.count({ where: { role: 'admin', status: 'active' } }),
    Job.count({ where: { status: 'active', adminVisibility: 'visible', [Op.or]: [
      { expiresAt: null }, { expiresAt: { [Op.gt]: new Date() } },
    ] } }),
    Application.count(),
    User.count({ where: { createdAt: { [Op.gte]: weekAgo } } }),
    Job.count({ where: { adminVisibility: 'hidden' } }),
    Company.count({ where: { adminStatus: 'suspended' } }),
    JobReport.count({ where: { status: 'new' } }),
  ]);
  return { candidates, employers, admins, activeJobs, applications, newUsersThisWeek,
    hiddenJobs, suspendedCompanies, newJobReports };
}

async function listUsers({ user, ip, page, limit, q, role }) {
  const where = { ...searchWhere(q, ['email', 'fullName']) };
  if (role) where.role = role;
  const result = await User.findAndCountAll({
    where,
    attributes: ['id', 'email', 'fullName', 'role', 'status', 'adminLocked', 'createdAt'],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    offset: (page - 1) * limit,
    limit,
  });
  return { items: result.rows.map((x) => ({ ...x.get({ plain: true }), id: Number(x.id), adminLocked: Boolean(x.adminLocked) })),
    total: Number(result.count), page, limit };
}

async function listJobs({ user, ip, page, limit, q }) {
  const result = await Job.findAndCountAll({
    where: searchWhere(q, ['title', '$company.name$']),
    attributes: ['id', 'title', 'status', 'adminVisibility', 'createdAt'],
    include: [
      { model: Company, as: 'company', attributes: ['id', 'name'], required: true },
      { model: User, as: 'recruiter', attributes: ['email'], required: true },
    ],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    offset: (page - 1) * limit,
    limit,
    distinct: true,
  });
  return { items: result.rows.map((x) => ({
    id: Number(x.id), title: x.title, status: x.status, adminVisibility: x.adminVisibility,
    createdAt: x.createdAt, companyId: Number(x.company.id), companyName: x.company.name,
    employerEmail: x.recruiter.email,
  })), total: Number(result.count), page, limit };
}

async function listCompanies({ user, ip, page, limit, q }) {
  const result = await Company.findAndCountAll({
    where: searchWhere(q, ['name', 'industry', '$employer.email$']),
    attributes: ['id', 'name', 'industry', 'location', 'adminStatus', 'employerId'],
    include: [{ model: User, as: 'employer', attributes: ['email'], required: true }],
    order: [['id', 'DESC']],
    offset: (page - 1) * limit,
    limit,
    distinct: true,
  });
  return { items: result.rows.map((x) => ({
    id: Number(x.id), name: x.name, industry: x.industry, location: x.location,
    adminStatus: x.adminStatus, employerId: Number(x.employerId), employerEmail: x.employer.email,
  })), total: Number(result.count), page, limit };
}

async function listAuditLogs({ page, limit, q, action, from, to }) {
  const meaningfulActions = [
    'user.lock', 'user.unlock', 'job.hidden', 'job.visible',
    'company.suspended', 'company.active', 'job_report.reviewing',
    'job_report.resolved', 'job_report.dismissed',
  ];
  const where = { action: action || { [Op.in]: meaningfulActions } };
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt[Op.gte] = from;
    if (to) where.createdAt[Op.lt] = to;
  }
  const search = String(q || '').replace(/[\[%_]/g, (c) => `[${c}]`);
  if (search) {
    where[Op.or] = ['action', 'targetType', 'reason', '$admin.email$'].map((field) => ({
      [field]: { [Op.like]: `%${search}%` },
    }));
  }
  const result = await AdminAuditLog.findAndCountAll({
    where,
    attributes: ['id', 'action', 'targetType', 'targetId', 'reason', 'ipAddress', 'createdAt', 'metadataJson'],
    include: [{ model: User, as: 'admin', attributes: ['email'], required: true }],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    offset: (page - 1) * limit,
    limit,
    distinct: true,
  });
  return { items: result.rows.map((x) => ({
    id: Number(x.id), action: x.action, targetType: x.targetType,
    targetId: x.targetId == null ? null : Number(x.targetId), reason: x.reason,
    ipAddress: x.ipAddress, createdAt: x.createdAt, adminEmail: x.admin.email,
    metadata: x.metadataJson,
  })), total: Number(result.count), page, limit };
}

async function listReports(user, ip, status) {
  const result = await JobReport.findAll({
    where: status ? { status } : undefined,
    attributes: ['id', 'jobId', 'reporterId', 'fullName', 'phone', 'address', 'email', 'content', 'status', 'adminNote', 'createdAt', 'updatedAt'],
    include: [{ model: Job, as: 'job', attributes: ['title'], required: true,
      include: [{ model: Company, as: 'company', attributes: ['name'], required: true }] }],
    order: [[sequelize.literal("CASE [JobReport].[status] WHEN N'new' THEN 0 WHEN N'reviewing' THEN 1 ELSE 2 END"), 'ASC'], ['createdAt', 'DESC'], ['id', 'DESC']],
    limit: 200,
  });
  return result.map((x) => ({
    id: Number(x.id), jobId: Number(x.jobId), jobTitle: x.job.title, companyName: x.job.company.name,
    reporterId: Number(x.reporterId), fullName: x.fullName, phone: x.phone, address: x.address,
    email: x.email, content: x.content, status: x.status, adminNote: x.adminNote,
    createdAt: x.createdAt, updatedAt: x.updatedAt,
  }));
}

async function updateJobVisibility(input) {
  return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE }, async (tx) => {
    const found = await sequelize.query('SELECT id,admin_visibility FROM dbo.jobs WITH (UPDLOCK,ROWLOCK) WHERE id=:id', {
      replacements: { id: input.id }, transaction: tx, type: QueryTypes.SELECT,
    });
    if (!found.length) return 'missing';
    if (found[0].admin_visibility === input.visibility) return 'unchanged';

    // SQL Server's trigger updates updated_at; silent avoids Sequelize adding an OUTPUT clause.
    const [affected] = await Job.update({ adminVisibility: input.visibility }, {
      where: { id: input.id }, transaction: tx, silent: true,
    });
    if (Number(affected) !== 1) return 'missing';

    await AdminAuditLog.create({
      adminId: input.adminId,
      action: `job.${input.visibility}`,
      targetType: 'job',
      targetId: input.id,
      reason: input.reason,
      ipAddress: String(input.ip || '').slice(0, 45) || null,
      createdAt: sequelize.literal('SYSUTCDATETIME()'),
    }, { transaction: tx });
    return 'ok';
  });
}
async function lockUser(input) {
  return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE }, async (tx) => {
    const found = await sequelize.query('SELECT id,role,admin_locked FROM dbo.users WITH (UPDLOCK,ROWLOCK) WHERE id=:id', {
      replacements: { id: input.id }, transaction: tx, type: QueryTypes.SELECT,
    });
    if (!found.length) return 'missing';
    if (found[0].role === 'admin') return 'admin';
    if (Boolean(found[0].admin_locked) === input.locked) return 'unchanged';

    const [affected] = await User.update({ adminLocked: input.locked }, {
      where: { id: input.id }, transaction: tx, silent: true,
    });
    if (Number(affected) !== 1) return 'missing';

    await AdminAuditLog.create({
      adminId: input.adminId,
      action: input.locked ? 'user.lock' : 'user.unlock',
      targetType: 'user',
      targetId: input.id,
      reason: input.reason,
      ipAddress: String(input.ip || '').slice(0, 45) || null,
      createdAt: sequelize.literal('SYSUTCDATETIME()'),
    }, { transaction: tx });
    return 'ok';
  });
}
async function updateCompanyStatus(input) {
  return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE }, async (tx) => {
    const found = await sequelize.query('SELECT id,admin_status FROM dbo.companies WITH (UPDLOCK,ROWLOCK) WHERE id=:id', {
      replacements: { id: input.id }, transaction: tx, type: QueryTypes.SELECT,
    });
    if (!found.length) return 'missing';
    if (found[0].admin_status === input.status) return 'unchanged';

    const [affected] = await Company.update({ adminStatus: input.status }, {
      where: { id: input.id }, transaction: tx, silent: true,
    });
    if (Number(affected) !== 1) return 'missing';

    await AdminAuditLog.create({
      adminId: input.adminId,
      action: `company.${input.status}`,
      targetType: 'company',
      targetId: input.id,
      reason: input.reason,
      ipAddress: String(input.ip || '').slice(0, 45) || null,
      createdAt: sequelize.literal('SYSUTCDATETIME()'),
    }, { transaction: tx });
    return 'ok';
  });
}
async function updateReport(input) {
  return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE }, async (tx) => {
    const found = await sequelize.query('SELECT id,status,admin_note FROM dbo.job_reports WITH (UPDLOCK,ROWLOCK) WHERE id=:id', {
      replacements: { id: input.id }, transaction: tx, type: QueryTypes.SELECT,
    });
    if (!found.length) return false;
    if (found[0].status === input.status && (found[0].admin_note || '') === (input.note || '')) return 'unchanged';

    const [affected] = await JobReport.update({
      status: input.status,
      adminNote: input.note || null,
      updatedAt: sequelize.literal('SYSUTCDATETIME()'),
    }, { where: { id: input.id }, transaction: tx, silent: true });
    if (Number(affected) !== 1) return false;

    await AdminAuditLog.create({
      adminId: input.adminId,
      action: `job_report.${input.status}`,
      targetType: 'job_report',
      targetId: input.id,
      reason: input.note || 'Admin cập nhật trạng thái phản ánh',
      ipAddress: String(input.ip || '').slice(0, 45) || null,
      createdAt: sequelize.literal('SYSUTCDATETIME()'),
    }, { transaction: tx });
    return 'updated';
  });
}
module.exports = { overview, listUsers, listJobs, listCompanies, listAuditLogs, listReports, lockUser, updateCompanyStatus, updateJobVisibility, updateReport };
