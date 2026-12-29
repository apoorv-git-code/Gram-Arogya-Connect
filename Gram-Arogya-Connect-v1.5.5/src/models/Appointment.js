'use strict';
const { Schema, model } = require('mongoose');
const appointmentSchema = new Schema({
  patientId:{type:String,required:true,index:true},
  patientName:{type:String,required:true,trim:true},
  facility:{type:String,required:true,trim:true,index:true},
  partnerId:String,
  hospitalRef:{ciphertext:String,iv:String,authTag:String},
  linkedAt:Date,
  checkedInAt:Date,
  facilityKey:{type:String,required:true},
  dependentName:{type:String,default:'',trim:true},
  date:{type:String,required:true},
  slot:{type:String,required:true,trim:true},
  tokenNumber:{type:String,required:true,unique:true,index:true},
  status:{type:String,enum:['confirmed','completed','cancelled'],default:'confirmed',index:true}
},{timestamps:true});
// Only dated visits occupy a slot. Legacy rows have no date.
const active = {partialFilterExpression:{status:'confirmed',date:{$type:'string'}}};
appointmentSchema.index({partnerId:1,date:1,slot:1},{partialFilterExpression:{partnerId:{$type:'string'}}});
appointmentSchema.index({facilityKey:1,date:1,slot:1},{...active,unique:true});
appointmentSchema.index({patientId:1,dependentName:1,date:1,slot:1},{...active,unique:true});
module.exports=model('Appointment',appointmentSchema);
