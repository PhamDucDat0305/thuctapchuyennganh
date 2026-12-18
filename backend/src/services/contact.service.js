const { sendContactEmail } = require('./emailService');

function makeError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function submitContact(body = {}) {
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (!fullName || fullName.length > 150) throw makeError('Họ tên là bắt buộc và tối đa 150 ký tự', 400);
  if (!email || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw makeError('Email không hợp lệ', 400);
  }
  if (!subject || subject.length > 200 || /[\r\n]/.test(subject)) {
    throw makeError('Chủ đề là bắt buộc và tối đa 200 ký tự', 400);
  }
  if (!message || message.length > 5000) throw makeError('Nội dung là bắt buộc và tối đa 5.000 ký tự', 400);

  await sendContactEmail({ fullName, email, subject, message });
  return { ok: true };
}

module.exports = { submitContact };
