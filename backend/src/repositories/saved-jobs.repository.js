const { QueryTypes, Op, literal } = require('sequelize');
const { sequelize, SavedJob, Job, Company, User } = require('../models');

async function listByCandidate(candidateId) {
  const rows = await sequelize.query(`
    SELECT s.candidate_id AS userId, s.job_id AS jobId, s.saved_at AS savedAt,
      j.title, j.location, j.salary_display AS salary, j.status AS jobStatus,
      j.admin_visibility AS adminVisibility, j.expires_at AS expiresAt,
      j.recruiter_id AS recruiterId, c.id AS companyId, c.name AS companyName,
      CAST(CASE WHEN j.status=N'active' AND j.admin_visibility=N'visible'
        AND c.admin_status=N'active' AND u.admin_locked=0
        AND (j.expires_at IS NULL OR j.expires_at>SYSUTCDATETIME())
        THEN 1 ELSE 0 END AS bit) AS isAvailable
    FROM dbo.saved_jobs s
    INNER JOIN dbo.jobs j ON j.id=s.job_id
    INNER JOIN dbo.companies c ON c.id=j.company_id
    INNER JOIN dbo.users u ON u.id=j.recruiter_id
    WHERE s.candidate_id=:candidateId
    ORDER BY s.saved_at DESC, s.job_id DESC`, {
    replacements: { candidateId },
    type: QueryTypes.SELECT,
  });
  return rows.map((row) => ({
    userId: Number(row.userId),
    jobId: Number(row.jobId),
    savedAt: row.savedAt,
    title: row.title,
    location: row.location,
    salary: row.salary,
    jobStatus: row.jobStatus,
    adminVisibility: row.adminVisibility,
    expiresAt: row.expiresAt,
    recruiterId: Number(row.recruiterId),
    companyId: Number(row.companyId),
    companyName: row.companyName,
    isAvailable: Boolean(row.isAvailable),
  }));
}

async function exists(candidateId, jobId) {
  return Boolean(await SavedJob.findOne({
    attributes: ['candidateId'],
    where: { candidateId, jobId },
    raw: true,
  }));
}

async function lockExisting(candidateId, jobId, transaction) {
  // Preserve SQL Server key/range lock semantics from the original implementation.
  const rows = await sequelize.query(`
    SELECT TOP (1) 1 AS found
    FROM dbo.saved_jobs WITH (UPDLOCK, HOLDLOCK)
    WHERE candidate_id = :candidateId AND job_id = :jobId`, {
    replacements: { candidateId, jobId },
    type: QueryTypes.SELECT,
    transaction,
  });
  return rows.length > 0;
}

async function isJobAvailable(jobId, transaction) {
  const job = await Job.findOne({
    attributes: ['id'],
    where: {
      id: jobId,
      status: 'active',
      adminVisibility: 'visible',
      [Op.or]: [
        { expiresAt: null },
        { expiresAt: { [Op.gt]: literal('SYSUTCDATETIME()') } },
      ],
    },
    include: [
      { model: Company, as: 'company', attributes: [], required: true, where: { adminStatus: 'active' } },
      { model: User, as: 'recruiter', attributes: [], required: true, where: { adminLocked: false } },
    ],
    transaction,
  });
  return Boolean(job);
}

async function remove(candidateId, jobId, transaction) {
  return sequelize.query(`
    DELETE FROM dbo.saved_jobs
    WHERE candidate_id = :candidateId AND job_id = :jobId`, {
    replacements: { candidateId, jobId },
    transaction,
  });
}

async function create(candidateId, jobId, transaction) {
  // Let SQL Server populate saved_at from its DEFAULT constraint.
  return sequelize.query(`
    INSERT INTO dbo.saved_jobs (candidate_id, job_id)
    VALUES (:candidateId, :jobId)`, {
    replacements: { candidateId, jobId },
    transaction,
  });
}

module.exports = { listByCandidate, exists, lockExisting, isJobAvailable, remove, create };
