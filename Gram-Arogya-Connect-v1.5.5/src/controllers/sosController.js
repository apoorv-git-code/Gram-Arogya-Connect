'use strict';

// There is no dispatch provider. Do not log, broadcast or acknowledge an alert.
function dispatch(req, res) {
  return res.status(503).json({
    success: false,
    message: 'Ambulance dispatch is unavailable here. Use your phone to call emergency services directly.'
  });
}
module.exports = {dispatch};