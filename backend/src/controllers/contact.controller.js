const service = require('../services/contact.service');

async function submit(req, res) {
  return res.json(await service.submitContact(req.body));
}

module.exports = { submit };
