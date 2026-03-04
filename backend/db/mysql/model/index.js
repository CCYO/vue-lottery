// db/mysql/models/index.js

/**
 * DB 導出中心，負責載入實例、模型，並定義所有關聯
 */

const User = require("./User");
const Award = require("./Award");
const Line = require("./Line");
const Lottery = require("./Lottery");
const UserIdentityLink = require("./UserIdentityLink");
const Session = require("./Session");
const OAuthState = require("./OAuthState");

// User <-> UserIdentityLink (1:1)
User.hasOne(UserIdentityLink, {
  foreignKey: "user_id", // UserIdentityLink 表的主鍵/外部鍵
  as: "identityLink",
  onDelete: "CASCADE", // 刪除 User 時，連帶刪除 Link 記錄
});

// Session <-> User (1:1)
Session.belongsTo(User, { foreignKey: "user_id", as: "sessionUser" });
User.hasOne(Session, { foreignKey: "user_id", as: "userSession" });

// UserIdentityLink <-> User (N:1)
UserIdentityLink.belongsTo(User, { foreignKey: "user_id", as: "account" });

// Line <-> UserIdentityLink (1:1)
Line.hasOne(UserIdentityLink, {
  foreignKey: "line_id", // UserIdentityLink 表中使用 'line_id' 作為外部鍵指向 Line.id
  as: "linkedIdentity",
  onDelete: "CASCADE", // 刪除 Line 憑證時，連帶刪除 Link 記錄
});

// UserIdentityLink <-> Line (N:1)
UserIdentityLink.belongsTo(Line, {
  foreignKey: "line_id",
  as: "lineCredential",
});

// User <-> Lottery (1:1)
User.hasOne(Lottery, {
  foreignKey: "user_id",
  as: "lotteryTicket",
  onDelete: "CASCADE", // 刪除 User 時，連帶刪除 Lottery 記錄 (避免孤立的抽獎紀錄)
});

// Award <-> Lottery (1:M)
Award.hasMany(Lottery, {
  foreignKey: "award_id",
  as: "winningTickets",
});

// Lottery <-> Award (N:1)
Lottery.belongsTo(Award, {
  foreignKey: "award_id",
  as: "award",
});

// Lottery <-> User (N:1)
Lottery.belongsTo(User, {
  foreignKey: "user_id",
  as: "user",
});

/**
 * 1:1 與 1: N
 * onDelete: 'SET NULL'
 * onUpdate: 'CASCADE'
 *
 * 1: N
 * onDelete: 'NO ACTION' → 我觀察到的，網路資料卻都說是 SET NULL
 * onUpdate: 'CASCADE'
 *
 * N:M
 * onDelete: 'CASCADE'
 * onUpdate: 'CASCADE'
 *
 * onDelete 當 User 被刪除時，Link 記錄也應該被刪除
 */

module.exports = {
  OAuthState,
  User,
  Award,
  Line,
  Lottery,
  UserIdentityLink,
  Session,
  _seq: require("../seq"), // 僅提供 _sync 使用
};
