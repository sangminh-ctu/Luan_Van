const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const UserAuditEvent = sequelize.define('UserAuditEvent', {
    event_id: {
        type: DataTypes.BIGINT,
        primaryKey: true,
        autoIncrement: true
    },
    user_id: {
        type: DataTypes.INTEGER,
        allowNull: false
    },
    action: {
        type: DataTypes.STRING(30),
        allowNull: false
    },
    previous_value: {
        type: DataTypes.STRING(50),
        allowNull: true
    },
    new_value: {
        type: DataTypes.STRING(50),
        allowNull: true
    },
    reason: {
        type: DataTypes.STRING(500),
        allowNull: false
    },
    actor_id: {
        type: DataTypes.INTEGER,
        allowNull: false
    },
    created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    }
}, {
    tableName: 'user_audit_event',
    timestamps: false
});

module.exports = UserAuditEvent;
