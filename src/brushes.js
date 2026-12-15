// Wet-on-wet has no directional stamp. The other recipes are measured
// in model units. The filbert is drawn downwards in local surface space.
export const brushes={
  granulating:{name:'Granulated wash', stamp:0, length:1, width:1},
  filbert:{name:'Soft filbert', stamp:1, length:.91, width:.61},
  flat:{name:'Broad flat brush', stamp:2, length:1.6, width:2.57},
  dry:{name:'Dry bristle', stamp:3, length:.93, width:.58}
}

export function brushRecipe({brush,brushSize=1,pooling=1}){
  const {stamp,length,width}=brushes[brush]??brushes.flat
  return [stamp,1/(length*brushSize),1/(width*brushSize),pooling]
}
