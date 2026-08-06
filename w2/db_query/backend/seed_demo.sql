-- Sample data for the database query tool export demo.
CREATE DATABASE IF NOT EXISTS db_query_demo
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE db_query_demo;

DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS customers;

CREATE TABLE customers (
  id          INT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  email       VARCHAR(150),
  city        VARCHAR(50),
  created_at  DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO customers (id, name, email, city, created_at) VALUES
  (1, 'Alice Chen',   'alice@example.com',   'Shanghai', '2026-01-15 09:30:00'),
  (2, 'Bob Wang',     'bob@example.com',     'Beijing',  '2026-02-03 14:20:00'),
  (3, 'Carol Liu',    'carol@example.com',   'Shenzhen', '2026-03-21 11:05:00'),
  (4, 'David Zhang',  'david@example.com',   'Hangzhou', '2026-04-10 16:45:00'),
  (5, 'Eve Sun',      'eve@example.com',     'Shanghai', '2026-05-18 10:15:00');

CREATE TABLE orders (
  id            INT PRIMARY KEY,
  customer_id   INT NOT NULL,
  product       VARCHAR(100) NOT NULL,
  amount        DECIMAL(10,2) NOT NULL,
  status        VARCHAR(20) NOT NULL,
  ordered_at    DATETIME
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO orders (id, customer_id, product, amount, status, ordered_at) VALUES
  (101, 1, 'Mechanical Keyboard', 599.00,  'paid',    '2026-06-01 09:00:00'),
  (102, 2, '4K Monitor',          1899.00, 'paid',    '2026-06-05 13:30:00'),
  (103, 1, 'USB-C Hub',           259.00,  'pending', '2026-06-08 10:10:00'),
  (104, 3, 'Wireless Mouse',      149.00,  'paid',    '2026-06-12 15:20:00'),
  (105, 4, 'Laptop Stand',        199.00,  'refunded','2026-06-15 11:45:00'),
  (106, 5, 'Webcam 1080p',        329.00,  'paid',    '2026-06-20 09:50:00'),
  (107, 2, 'Desk Lamp',           189.00,  'pending', '2026-06-22 14:00:00');

SELECT 'seeded OK' AS status;
