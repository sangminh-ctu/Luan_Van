const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const User = sequelize.define('User', {
    user_id: { 
        type: DataTypes.INTEGER, 
        primaryKey: true, 
        autoIncrement: true 
    },
    full_name: { 
        type: DataTypes.STRING(150), 
        allowNull: false 
    },
    email: { 
        type: DataTypes.STRING(150), 
        allowNull: false, 
        unique: true 
    },
    password: { 
        type: DataTypes.STRING(255), 
        allowNull: true 
    },
    google_id: {
        type: DataTypes.STRING(255),
        allowNull: true,
        unique: true
    },
    auth_provider: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'local'
    },
    phone: { 
        type: DataTypes.STRING(20) 
    },
    role: { 
        type: DataTypes.STRING(20), 
        allowNull: false, 
        defaultValue: 'customer' 
    },
    status: {
        type: DataTypes.STRING(10),
        allowNull: false,
        defaultValue: 'active'
    },
    auth_version: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0
    },
    reward_points_balance: { 
        type: DataTypes.INTEGER, 
        defaultValue: 0 
    },
    created_at: { 
        type: DataTypes.DATE, 
        defaultValue: DataTypes.NOW 
    }
}, {
    tableName: 'users',
    timestamps: false
});

module.exports = User;
