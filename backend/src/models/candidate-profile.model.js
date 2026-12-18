module.exports = (sequelize, DataTypes) => sequelize.define('CandidateProfile', {
  userId: { type: DataTypes.BIGINT, primaryKey: true, field: 'user_id' },
  title: { type: DataTypes.STRING(200), allowNull: true, field: 'title' },
  location: { type: DataTypes.STRING(200), allowNull: true, field: 'location' },
  experience: { type: DataTypes.STRING(100), allowNull: true, field: 'experience' },
  skills: { type: DataTypes.TEXT, allowNull: true, field: 'skills' },
  createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
  updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
}, { tableName: 'candidate_profiles', timestamps: false });
