const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const StaffProfile = sequelize.define('StaffProfile', {
    user_id: {
        type: DataTypes.INTEGER,
        primaryKey: true
    },
    staff_code: {
        type: DataTypes.STRING(20),
        allowNull: false
    },
    department: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    created_by: {
        type: DataTypes.INTEGER,
        allowNull: false
    },
    created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    },
    updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    }
}, {
    tableName: 'staff_profile',
    timestamps: false
});

module.exports = StaffProfile;
