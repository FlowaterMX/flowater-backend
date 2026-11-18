import mysql from 'mysql2/promise';

const pool = mysql.createPool({
  host: process.env.DBHOST,
  user: process.env.DBUSER,
  password: process.env.DBPASSWORD,
  database: process.env.DATABASE,
  connectionLimit: 10,
});

module.exports = pool;
