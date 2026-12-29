'use strict';

// These are GAC visit-planning windows, not a facility's clinical roster.
const slots = ['09:00', '11:30', '14:00', '15:30', '17:00', '18:30'];
function indiaClock(now = Date.now()) {
  return new Date(now + 330 * 60000).toISOString().slice(0, 16);
}
function validDate(date, now = Date.now()) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date) &&
    date >= indiaClock(now).slice(0, 10) && date <= indiaClock(now + 6 * 86400000).slice(0, 10);
}
function availableSlots(date, now = Date.now()) {
  return slots.filter(slot => date + 'T' + slot > indiaClock(now));
}
function validateAppointment(req, res, next) {
  const {facility, date, slot, dependentName = ''} = req.body || {};
  const reject = message => res.status(400).json({success:false, message});
  if (typeof facility !== 'string' || !facility.trim() || facility.length > 200) return reject('Choose a facility.');
  if (typeof dependentName !== 'string' || dependentName.length > 100) return reject('Check the family member name.');
  if (!validDate(date) || !availableSlots(date).includes(slot)) return reject('Select a future visit time within the next seven days.');
  req.body.facility = facility.trim();
  req.body.dependentName = dependentName.trim();
  next();
}
module.exports = {validateAppointment, validDate, availableSlots, indiaClock, slots};
