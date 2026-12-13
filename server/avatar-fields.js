const avatarOptions={
 body:['compact','balanced','broad'],
 kit:['jersey','sleeveless','tracksuit','court-dress'],
 hair:['crop','waves','braids','ponytail','bun','shaved'],
 skin:['light','warm','deep'],
};
const avatarDefaults={body:'balanced',kit:'jersey',hair:'crop',skin:'warm'};
function cleanAvatar(input){
 return Object.fromEntries(Object.entries(avatarOptions).map(([key,values])=>{
   const value=input&&typeof input==='object'?input[key]:null;
   return [key,values.includes(value)?value:avatarDefaults[key]];
 }));
}

export {cleanAvatar};
