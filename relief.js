import * as THREE from './build/three.module.min.js';
// Keep the edge profile independent of the distance the shadow spreads.
let compact=Number(tiles.classList.contains('small')),shadowGain=1;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*t*(10+t*(6*t-15))};
let frame=0,desired=compact;
new MutationObserver(()=>{
 const target=Number(tiles.classList.contains('small'));
 if(target===desired)return;
 desired=target;cancelAnimationFrame(frame);
 const edge0=compact,cast0=shadowGain,start=performance.now();
 function step(now){
  const t=reduceMotion.matches?1500:Math.max(0,now-start);
  const profile=target?smooth((t-425)/475):smooth((t-95)/460);
  compact=edge0+(target-edge0)*profile;
  shadowGain=target?cast0+(1-cast0)*smooth(t/710):
   cast0+(.26-cast0)*smooth(t/175)+.74*smooth((t-650)/605);
  paint();
  if(t<(target?900:1255))frame=requestAnimationFrame(step)
 }
 frame=requestAnimationFrame(step)
}).observe(tiles,{attributes:true,attributeFilter:['class']});
async function setup(){

 const canvas=document.createElement('canvas');
 const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
 if(!context)return software();
 const renderer=new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
 renderer.debug.onShaderError=()=>{throw Error("Relief shader could not compile")};
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(0,896,1000,0,.1,500);
 camera.position.z=100;
 const loader=new THREE.TextureLoader();
 const [raw,die,occlusion,small]=await Promise.all([fetch('letters.bin').then(r=>r.arrayBuffer()),loader.loadAsync('letters.png'),loader.loadAsync('diffuse.png'),loader.loadAsync('smallNormals.png')]);
 const count=new Uint32Array(raw,0,1)[0];
 const data=new Float32Array(raw,4,count*3);
 for(let i=0;i<data.length;i+=3){data[i]+=.5;data[i+1]=999.5-data[i+1]}
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.BufferAttribute(data,3));
 geo.setIndex(new THREE.BufferAttribute(new Uint32Array(raw,4+count*12),1));
 geo.computeVertexNormals();
 const light=new THREE.Vector3(.88,.8,.6);

 const mat=new THREE.ShaderMaterial({
 uniforms:{shadowGain:{value:shadowGain},compact:{value:compact},small:{value:small},die:{value:die},occlusion:{value:occlusion},light:{value:light}},
 vertexShader:`
 varying vec2 st;
 varying vec3 facet;
 varying float height;
 void main(){
  st=position.xy/vec2(896.,1000.);
  facet=normal;
  height=position.z;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
 fragmentShader:`
 varying vec2 st;
 varying vec3 facet;
 varying float height;
 uniform sampler2D die,occlusion;
 uniform vec3 light;
 uniform float compact,shadowGain; uniform sampler2D small;
 void main(){
  vec3 d=mix(texture2D(die,st).rgb,texture2D(small,st).rgb,compact);
  vec2 slope=(d.xy*255.-128.)/109.;
  vec3 n=normalize(mix(vec3(slope,1.),normalize(facet),.14));
  vec2 local=fract(st*2.)*vec2(448.,500.)-vec2(224.,250.);
  vec2 origin=vec2(st.x<.5?-150.:150.,st.y>.5?360.:0.);
  if(st.x>.5)origin.y-=360.;
  vec2 surface=(local+origin)*(1.-compact)/570.;
  vec3 l=normalize(vec3(light.xy-surface,1.04-height/570.));
  vec2 delta=(.48+.52*shadowGain)*(1.+compact)*l.xy/vec2(896.,1000.);
  float onFace=smoothstep(.15,.88,d.b);
  float shadow=.101*texture2D(occlusion,st+delta*2.2).r+
    .132*texture2D(occlusion,st+delta*6.).g+
    .064*texture2D(occlusion,st+delta*13.).b;
  float lambert=dot(n,l)-l.z;
  float sheen=pow(max(0.,dot(n,normalize(l+vec3(0.,0.,1.)))),18.);
  float edge=length(n.xy);
  float shade=mix(.17,.245,step(0.,lambert))*lambert+.09*sheen*edge+.006*height/3.-shadow*shadowGain*(1.-onFace);
  float white=step(0.,shade);
  float alpha=clamp(abs(shade)*mix(1.14,14.82,white),0.,.98);
  alpha=min(.98,alpha*(1.+compact*.75));
  alpha*=mix(.70,1.-.48*compact,white);
  gl_FragColor=vec4(vec3(white)*alpha,alpha);
 }`
 });
 scene.add(new THREE.Mesh(geo,mat));
 renderer.setSize(896,1000,false);
 function render(a,b){
  light.set(a*(1-compact)+compact*1.05,-b*(1-compact)+compact*1.35,.61);
  mat.uniforms.compact.value=compact;mat.uniforms.shadowGain.value=shadowGain;
  renderer.render(scene,camera);
  stamps.forEach((c,i)=>{
   c.clearRect(0,0,448,500);
   c.drawImage(canvas,i%2*448,Math.floor(i/2)*500,448,500,0,0,448,500);
  });
  updateMarks();
 }
 render(x,y);
 tiles.classList.add('rendered');
 window.renderRelief=render;

 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lastFrame=true;software()});
 canvas.addEventListener('webglcontextrestored',()=>{lastFrame=false;render(x,y);tiles.classList.add('rendered');window.renderRelief=render});
}
// Software lighting uses the very same surface and occlusion atlas.
let lastFrame=false;
async function software(){
 const map=async url=>{
  const im=new Image();im.src=url;await im.decode();
  const c=document.createElement('canvas');c.width=896;c.height=1000;
  const ctx=c.getContext('2d');ctx.drawImage(im,0,0);
  return ctx.getImageData(0,0,896,1000).data
 };
 const [d,o]=await Promise.all(['letters.png','diffuse.png'].map(map));
 if(window.renderRelief&&!lastFrame)return;
 const layers=stamps.map((s,k)=>{
  const im=s.createImageData(448,500),points=[];
  for(let i=0;i<448*500;i++){
   const j=4*((i%448)+(k%2)*448+(Math.floor(i/448)+Math.floor(k/2)*500)*896);
   const a=(d[j]-128)/109,b=(d[j+1]-128)/109;
   const shadow=(1-d[j+2]/255)*(.1*o[j]+.13*o[j+1]+.06*o[j+2])/255;
   if(Math.abs(a)+Math.abs(b)>.01||shadow>.001)points.push([i*4,a,b,1/Math.sqrt(1+a*a+b*b),shadow]);
  }
  return (u,v,z)=>{
   for(const [i,a,b,n,sh] of points){
    const l=(u*a+v*b+z)*n-z, shade=l*(l>0?.245:.17)-sh*shadowGain;
    im.data[i]=im.data[i+1]=im.data[i+2]=shade>0?255:0;
    im.data[i+3]=Math.min(255,Math.abs(shade)*(shade>0?3510:310))*(shade>0?1-.48*compact:.70);
   }
   s.putImageData(im,0,0)
  }
 });
 window.renderRelief=(a,b)=>{const z=1/Math.hypot(a,b,1);layers.forEach(f=>f(a*z,-b*z,z));updateMarks()};
 paint()
}
setup().catch(software);
