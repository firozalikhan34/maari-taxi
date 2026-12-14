-- Run once on an existing MySQL database before enabling Razorpay payments.
ALTER TABLE bookings
  ADD COLUMN payment_method VARCHAR(16) NOT NULL DEFAULT 'cash',
  ADD COLUMN payment_status VARCHAR(16) NOT NULL DEFAULT 'unpaid',
  ADD COLUMN razorpay_order_id VARCHAR(80) NULL,
  ADD COLUMN razorpay_payment_id VARCHAR(80) NULL;

CREATE UNIQUE INDEX idx_bookings_razorpay_order_id ON bookings (razorpay_order_id);
CREATE UNIQUE INDEX idx_bookings_razorpay_payment_id ON bookings (razorpay_payment_id);
