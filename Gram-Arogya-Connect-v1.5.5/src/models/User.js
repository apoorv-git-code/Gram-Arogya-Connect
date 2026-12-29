'use strict';
const { Schema, model } = require('mongoose');
const userSchema = new Schema({
  name:{type:String,required:true,trim:true},
  loginId:{type:String,required:true,unique:true,index:true,lowercase:true,trim:true},
  passwordHash:{type:String,required:true}, passwordSalt:{type:String,required:true},
  recovery: {
    digest: { type:String, select:false },
    issuedAt: Date, expiresAt: Date, attempts: Number
  },
  patientId:{type:String,required:true,unique:true,index:true},
  role:{type:String,enum:['patient','asha'],default:'patient',index:true},
  ashaVerified:{type:Boolean,default:false},
  ashaApplication:{
    status:{type:String,enum:['pending','rejected','verified','revoked']},
    staffCode:String, facilityCode:String, reference:String, submittedAt:Date
  },
  ashaReviews:{type:[{
    _id:false, decision:String, reviewer:String, at:Date,
    reference:String, staffCode:String, facilityCode:String
  }],default:undefined},
  assignedWorkerId:{type:String,index:true},
  assignmentId:{type:String,unique:true,sparse:true},
  location:{ lat:Number, lng:Number, accuracy:Number, updatedAt:Date },
  selectedPhc:{ id:String, name:String, lat:Number, lng:Number, distanceKm:Number },
  sessionTokenHash:{type:String,default:null}, sessionExpiresAt:{type:Date,default:null}
},{timestamps:true});
// Pending claims must never reserve a staff number. Existing verified accounts
// without a roster entry are excluded until reviewed.
userSchema.index({'ashaApplication.facilityCode':1,'ashaApplication.staffCode':1}, {
  unique:true, partialFilterExpression:{ashaVerified:true,'ashaApplication.staffCode':{$exists:true}}
});
module.exports = model('User', userSchema);
