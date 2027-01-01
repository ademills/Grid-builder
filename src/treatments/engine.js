/* eslint-disable no-unused-vars */
/* Mills static treatments: render engine. Pure JS on typed arrays, no DOM, so it can move into a Photoshop panel.
   F = fields for one artwork: id (part per pixel, 0 = gap), d (px to nearest part edge), near (nearest part), gx/gy (direction away from the edge)
   Surface effects: (F,p) => Float32 RGB. Print, Screen and Wear effects: (rgb,F,p) => Float32 RGB. Lengths scale with F.u (1 = 1400 px long side). */
// Written compactly as a prototype; formatting it is fine, changing the maths changes the approved look.
const Mills=(()=>{
const {sqrt,abs,min,max,floor,sin,cos,atan2,PI,exp,round,hypot,pow}=Math;
const cl=(x,a=0,b=1)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t, ss=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255), lum=c=>.299*c[0]+.587*c[1]+.114*c[2];
const rnd=(a,b=0)=>{let x=sin(a*127.1+b*311.7+17.3)*43758.5453;return x-floor(x)};
const hue=(t,o=0)=>[.5+.5*cos(6.283*(t+o)),.5+.5*cos(6.283*(t+o+.67)),.5+.5*cos(6.283*(t+o+.33))];
// ---- noise tiles
const T=512,white=new Float32Array(T*T);{let s=1234567;for(let i=0;i<T*T;i++){s=(s*1664525+1013904223)>>>0;white[i]=s/4294967296}}
let big=false; // drawn above preview size, where a grain cell is several pixels wide
const sm=(x,y)=>{const xi=floor(x),yi=floor(y);let fx=x-xi,fy=y-yi;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);
  const a=(yi&511)*T,b=((yi+1)&511)*T,c=xi&511,d=(xi+1)&511;return mix(mix(white[a+c],white[a+d],fx),mix(white[b+c],white[b+d],fx),fy)};
const wn=(x,y)=>big?cl((sm(x,y)-.5)*1.5+.5):white[((y|0)&511)*T+((x|0)&511)];
// Fine grain. When big it's soft-edged and on a turned grid, so it doesn't show as squares.
const gr_=(x,y)=>big?(sm(x*.94-y*.68,x*.68+y*.94)-.5)*1.5+.5:white[((y|0)&511)*T+((x|0)&511)];
// Scattered specks, 0 to 1.
const speck=(x,y)=>big?ss(1.02,1.1,gr_(x,y)):gr_(x,y)>.985?1:0;
const fbm=(x,y,o=4)=>{let v=0,a=.5,t=0;for(let i=0;i<o;i++){v+=a*sm(x,y);t+=a;a*=.5;x=x*2.03+19.7;y=y*2.03+7.3}return v/t};
// ---- blur: three box passes
function blur(a,w,h,r){r=max(0,round(r));if(!r)return Float32Array.from(a);let s=Float32Array.from(a),t=new Float32Array(w*h);const k=1/(2*r+1);
  for(let n=0;n<3;n++){
    for(let y=0;y<h;y++){const o=y*w;let v=0;for(let x=-r;x<=r;x++)v+=s[o+cl(x,0,w-1)];for(let x=0;x<w;x++){t[o+x]=v*k;v+=s[o+min(w-1,x+r+1)]-s[o+max(0,x-r)]}}
    const v=new Float32Array(w);for(let y=-r;y<=r;y++){const o=cl(y,0,h-1)*w;for(let x=0;x<w;x++)v[x]+=t[o+x]}
    for(let y=0;y<h;y++){const o=y*w,p=min(h-1,y+r+1)*w,q=max(0,y-r)*w;for(let x=0;x<w;x++){s[o+x]=v[x]*k;v[x]+=t[p+x]-t[q+x]}}}
  return s}
const blur3=(c,w,h,r)=>{const o=[0,1,2].map(k=>{const a=new Float32Array(w*h);for(let i=0;i<a.length;i++)a[i]=c[i*3+k];return blur(a,w,h,r)});return o};
// ---- exact distance + index of the nearest seed
function edt(seed,w,h){const I=1e9,f=new Float32Array(w*h),n=new Int32Array(w*h);
  for(let x=0;x<w;x++){let l=-1;for(let y=0;y<h;y++){const i=y*w+x;if(seed[i])l=y;f[i]=l<0?I:y-l;n[i]=l<0?-1:l*w+x}l=-1;for(let y=h-1;y>=0;y--){const i=y*w+x;if(seed[i])l=y;if(l>=0&&l-y<f[i]){f[i]=l-y;n[i]=l*w+x}}}
  const v=new Int32Array(w),z=new Float32Array(w+1),g=new Float64Array(w),m=new Int32Array(w);
  for(let y=0;y<h;y++){const o=y*w;for(let x=0;x<w;x++){const t=f[o+x];g[x]=t>=I?1e14:t*t;m[x]=n[o+x]}
    let k=0;v[0]=0;z[0]=-1e20;z[1]=1e20;for(let q=1;q<w;q++){let s;do{const r=v[k];s=(g[q]+q*q-g[r]-r*r)/(2*q-2*r)}while(s<=z[k]&&--k>=0);k++;v[k]=q;z[k]=s;z[k+1]=1e20}
    k=0;for(let q=0;q<w;q++){while(z[k+1]<q)k++;const r=v[k];f[o+q]=sqrt((q-r)*(q-r)+g[r]);n[o+q]=m[r]}}
  return{d:f,n}}
// ---- fields
function build(art,w,h,id,hide){const N=w*h;id=Uint16Array.from(id);const hid=new Uint8Array(art.cols.length+1);art.hid.forEach(i=>hid[i+1]=1);
  if(hide)for(let i=0;i<N;i++)if(hid[id[i]])id[i]=0;
  return fields({art,w,h,u:max(w,h)/1400,id,hid})}
function fields(F){const{w,h,id,art}=F,N=w*h,seed=new Uint8Array(N);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,a=id[i];if((x+1<w&&id[i+1]!==a)||(y+1<h&&id[i+w]!==a)||(x&&id[i-1]!==a)||(y&&id[i-w]!==a))seed[i]=1}
  const e=edt(seed,w,h),d=e.d,near=new Uint16Array(N);for(let i=0;i<N;i++){d[i]+=.5;let k=id[i];if(!k&&e.n[i]>=0){const j=e.n[i];for(const q of[j+1,j-1,j+w,j-w])if(id[q]){k=id[q];break}}near[i]=k}
  F.d=blur(d,w,h,1);F.near=near;
  const s=blur(d,w,h,max(1,2*F.u)),gx=new Float32Array(N),gy=new Float32Array(N);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,a=s[i+1]-s[i-1],b=s[i+w]-s[i-w],l=hypot(a,b)+1e-4;gx[i]=a/l;gy[i]=b/l}
  F.gx=gx;F.gy=gy;const n=art.cols.length+1;F.rgb=[hex(art.bg),...art.cols.map(hex)];
  const B=F.box=Array.from({length:n},()=>[1e9,1e9,0,0,0,0]);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,b=B[id[i]];if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(x>b[2])b[2]=x;if(y>b[3])b[3]=y;b[4]++;if(F.d[i]>b[5])b[5]=F.d[i]}
  F.fill=1-B[0][4]/N; // share of the page covered
  const area={};art.cols.forEach((c,i)=>area[c]=(area[c]||0)+B[i+1][4]);F.order=Object.keys(area).sort((a,b)=>area[b]-area[a]);F.rank=[0,...art.cols.map(c=>F.order.indexOf(c)+1)];
  return F}
// ---- shared lighting
// Rolls bright values off towards white, so highlights keep their shape and colour.
const roll=v=>v<=.87?v:1-.13*exp(-(v-.87)/.13);
// Direction across the nearest edge, as cos and sin of twice its angle, smoothed over r (1 = clear, 0 = no one direction).
// Opposite sides of a stroke agree, so there's no seam down its middle.
function across(F,r){const key='a'+r;if(F[key])return F[key];const{w,h,id,gx,gy,u}=F,N=w*h,a=new Float32Array(N),b=new Float32Array(N),m=new Float32Array(N);
  for(let i=0;i<N;i++)if(id[i]){const x=gx[i],y=gy[i];a[i]=x*x-y*y;b[i]=2*x*y;m[i]=1}
  const A=blur(a,w,h,r*u),B=blur(b,w,h,r*u),M=blur(m,w,h,r*u);for(let i=0;i<N;i++){const k=1/max(.02,M[i]);A[i]*=k;B[i]*=k}return F[key]=[A,B]}
// Light spilling from the shapes: every shape adds to it, so neighbouring colours blend.
function spill(F,r,ids=F.id){const{w,h,rgb,u}=F,c=new Float32Array(w*h*3);for(let i=0;i<w*h;i++)if(ids[i]){const q=rgb[ids[i]];put(c,i,q[0],q[1],q[2])}return blur3(c,w,h,r*u)}
// Smooths stepped edges between areas: each edge pixel is mixed by how much of it its own area covers.
// lab = area per pixel. With alpha, edges against area 0 go transparent instead.
function smooth(o,lab,w,h,alpha){const at_=[],val=[];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=lab[i];
    if(!((x&&lab[i-1]!==k)||(x<w-1&&lab[i+1]!==k)||(y&&lab[i-w]!==k)||(y<h-1&&lab[i+w]!==k)))continue;
    let own=0,all=0,n=0,r=0,g=0,b=0;
    for(let Y=max(0,y-2);Y<=min(h-1,y+2);Y++)for(let X=max(0,x-2);X<=min(w-1,x+2);X++){const j=Y*w+X,q=lab[j];all++;if(q===k){own++;continue}
      if(abs(X-x)<2&&abs(Y-y)<2&&(!alpha||q)){n++;r+=o[j*3];g+=o[j*3+1];b+=o[j*3+2]}}
    const c=cl(.5+(own/all-.5)*5,.5,1);if(c===1)continue;
    if(alpha){let gap=0;for(const j of[x?i-1:i,x<w-1?i+1:i,y?i-w:i,y<h-1?i+w:i])if(!lab[j]!==!k)gap=1;if(gap)alpha[i]=k?c:1-c}
    if(!n)continue;const q=alpha&&!k?0:c,e=(1-q)/n;at_.push(i);val.push(o[i*3]*q+r*e,o[i*3+1]*q+g*e,o[i*3+2]*q+b*e)}
  at_.forEach((i,n)=>put(o,i,val[n*3],val[n*3+1],val[n*3+2]));return o}
const light=a=>{a*=PI/180;return[cos(a),-sin(a)]}; // 0 = right, 90 = top
function normals(H,w,h,k=1){const nx=new Float32Array(w*h),ny=new Float32Array(w*h);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;nx[i]=(H[i-1]-H[i+1])*.5*k;ny[i]=(H[i-w]-H[i+w])*.5*k}return[nx,ny]}
function shadow(H,w,h,L,len,soft=2,slope=1){const o=new Float32Array(w*h),n=min(28,max(6,round(len)));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;let m=0;const jt=white[(y&511)*T+(x&511)];for(let k=1;k<=n;k++){const t=(k-jt)*len/n,X=x+L[0]*t|0,Y=y+L[1]*t|0;if(X<0||Y<0||X>=w||Y>=h)break;const q=H[Y*w+X]-H[i]-t*slope;if(q>m)m=q}o[i]=cl(m/2)}
  return blur(o,w,h,soft)}
const tube=t=>t>=1?1:sqrt(max(0,1-(1-t)*(1-t)));
const put=(o,i,r,g,b)=>{o[i*3]=r;o[i*3+1]=g;o[i*3+2]=b};
function bg(F){return lum(F.rgb[0])}
function glow(o,E,F,rs,k){const{w,h}=F;rs.forEach(([r,a])=>{const b=blur3(E,w,h,r*F.u);for(let i=0;i<w*h;i++)for(let c=0;c<3;c++)o[i*3+c]+=b[c][i]*a*k})}
function star(o,F,x,y,r,a,c=[1,1,1]){const{w,h}=F;for(let Y=max(0,y-r|0);Y<min(h,y+r);Y++)for(let X=max(0,x-r|0);X<min(w,x+r);X++){const dx=abs(X-x)/r,dy=abs(Y-y)/r,q=hypot(dx,dy);if(q>1)continue;
  const v=(exp(-dx*28-dy*3.5)+exp(-dy*28-dx*3.5))*(1-q)+.9*exp(-q*q*90)+.35*(1-q)*exp(-q*7)+.4*exp(-abs(dx-dy)*34-q*9);for(let k=0;k<3;k++)o[(Y*w+X)*3+k]+=v*a*c[k]}}
function palette(F){const s=[...new Set([F.art.bg,...F.order])].map(hex);return s}
function base(F){const{w,h,id,rgb}=F,o=new Float32Array(w*h*3);for(let i=0;i<w*h;i++){const c=rgb[id[i]];put(o,i,c[0],c[1],c[2])}return o}
const fabric=(x,y,u,c)=>{const s=3.2*u,X=x/s,Y=y/s,t=(floor(X)+floor(Y))&1,a=t?X-floor(X):Y-floor(Y),b=t?Y-floor(Y):X-floor(X);return .78+.3*sin(a*PI)*(.6+.4*sin(b*PI))+.1*(wn(X+40,Y)-.5)};

const S={},P={},C={},W={};
// ===== SURFACE =====
S.chrome=(F,p)=>{const{w,h,d,id,rgb,u,box}=F,N=w*h,o=new Float32Array(N*3),H=new Float32Array(N);
  for(let i=0;i<N;i++)if(id[i]){const bw=min(p.bevel*u,box[id[i]][5]);H[i]=tube(d[i]/bw)*bw}
  const[nx,ny]=normals(blur(H,w,h,3*u),w,h,1.1),B=rgb[0],hz=p.horizon/100;
  const sky=[[.03,.05,.28],[.12,.34,.86],[.55,.86,1],[1,1,1]],gr=[[.10,.02,.16],[.48,.08,.42],[1,.45,.35],[1,.9,.62],[1,1,.95]];
  const ramp=(R,t)=>{t=cl(t)*(R.length-1);const k=min(R.length-2,floor(t)),f=t-k;return[0,1,2].map(c=>mix(R[k][c],R[k+1][c],f))};const cand=[],g1=spill(F,6),g2=spill(F,20);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=id[i];
    if(!k){for(let n=0;n<3;n++)o[i*3+n]=B[n]*.8+(g1[n][i]*.16+g2[n][i]*.24)*(n===2?1.2:1);continue}
    const X=nx[i],Y=ny[i],nz=1/sqrt(1+X*X+Y*Y),b=box[k],fl=pow(nz,4);
    let v=.5+.5*(Y*.86+X*.5)*nz*1.12+.012*sin(x/(70*u)+y/(110*u));
    const c=mix3(ramp(sky,pow(cl(v/hz),1.25)),ramp(gr,pow(cl((v-hz)/(1-hz)),.8)),ss(hz-.012,hz+.012,v));
    const t=p.tint/100,q=rgb[k],m=max(...q,.3),sp=pow(cl(-Y*nz*.75-X*nz*.35+.56*nz),22),e=ss(0,1.3*u,d[i]),l=lum(c);
    for(let n=0;n<3;n++){let z=mix(c[n],mix(l*1.12*q[n]/m+pow(l,4)*.35,c[n],.25),t);o[i*3+n]=roll(z*mix(.4,1,e)+sp*.7)}
    if(sp>.8)cand.push(i)}
  let pl=[];for(let n=0;n<4000&&pl.length<p.glints&&cand.length;n++){const i=cand[floor(rnd(n,3)*cand.length)],x=i%w,y=i/w|0;if(pl.every(q=>hypot(q[0]-x,q[1]-y)>w*.16))pl.push([x,y])}
  pl.forEach(([x,y],n)=>star(o,F,x,y,(55+75*rnd(n,8))*u,1.1,[1,.96,1]));return o};

S.airbrush=(F,p)=>{const{w,h,d,id,rgb,u,box}=F,N=w*h,o=new Float32Array(N*3),H=new Float32Array(N),L=light(p.angle);
  for(let i=0;i<N;i++)if(id[i]){const bw=min(60*u,box[id[i]][5]);H[i]=tube(d[i]/bw)*bw}
  const[nx,ny]=normals(blur(H,w,h,3*u),w,h,1),dk=bg(F)<.5,K=new Float32Array(N*3),KA=new Float32Array(N);for(let i=0;i<N;i++)if(id[i]){KA[i]=1;for(let n=0;n<3;n++)K[i*3+n]=rgb[id[i]][n]}const kb=blur3(K,w,h,16*u),ka=blur(KA,w,h,16*u);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=id[i],g=(gr_(x/u*1.1,y/u*1.1)+gr_(x/u*.6+77,y/u*.6)-1)*p.spray/100;let c=rgb[k];
    if(!k){const q=[0,1,2].map(n=>kb[n][i]/max(.02,ka[i])),a=min(1,ka[i]*1.7)*ss(0,.1,ka[i]),s=cl(a*.75+g*.5*a+g*.06),v=1-.35*hypot(x/w-.5,y/h-.5)+g*.12;for(let n=0;n<3;n++)o[i*3+n]=mix(c[n]*v,dk?q[n]*.85:c[n]*.55,s*(dk?.7:.8));continue}
    const X=nx[i],Y=ny[i],nz=1/sqrt(1+X*X+Y*Y),df=(X*L[0]+Y*L[1])*nz;
    const sh=cl(.5-df*.62+g*.42),hi=cl(ss(.15,.95,df*.85+nz*.28)+g*.35),bo=cl(ss(.55,.95,-df)+g*.3)*.5,l=lum(c),dc=[c[0]*.34+.02,c[1]*.16,c[2]*.42+.09];
    for(let n=0;n<3;n++){let z=mix(c[n],dc[n],ss(.35,1,sh));z=mix(z,1,hi*p.high/100*.95);z=mix(z,mix(c[n],[.5,.7,1][n],.5),bo);o[i*3+n]=z}}
  return o};

S.neon=(F,p)=>{const{w,h,d,id,rgb,u,box}=F,N=w*h,o=new Float32Array(N*3),E=new Float32Array(N*3),r=p.width*u,wall=new Float32Array(N);
  const dark=rgb.map((_,i)=>rnd(i,5)<p.unlit/100),col=rgb.map(c=>{const m=max(...c);return m<.25?[.25,.35,1]:c.map(v=>pow(v/m,1.7))});
  const brk=box.map((b,i)=>null);const mode=box.map(b=>b[5]>r*3.2);
  for(let i=N-1;i>=0;i--){const k=id[i];if(k&&!brk[k]&&mode[k]&&abs(d[i]-r*1.3)<1)brk[k]=[i%w,i/w|0]}
  const S0=new Float32Array(N);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;wall[i]=.055+.05*fbm(x/(9*u),y/(9*u),3)+.03*fbm(x/(120*u),y/(120*u),2)}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=id[i];if(!k)continue;const m=box[k][5];let q=mode[k]?abs(d[i]-r*1.3):max(0,min(m,r*1.15)-d[i]),R=mode[k]?r:min(m,r*1.15);
    const b=brk[k];if(b){const e=hypot(x-b[0],y-b[1]);if(e<r*1.5){if(e<r*1.5&&q<r*.9)S0[i]=2+cl((r*.9-q)/max(1,.5*u))*cl((r*1.5-e)/max(1,.5*u));continue}}
    if(q<R){const t=q/R,a=sqrt(1-t*t);S0[i]=dark[k]?-a:a;if(!dark[k])for(let n=0;n<3;n++)E[i*3+n]=col[k][n]*a}}
  const g=[[7,1.1],[22,.9],[70,1]].map(([a,k])=>[blur3(E,w,h,a*u),k*p.glow/100]);
  for(let i=0;i<N;i++){const s=S0[i];for(let n=0;n<3;n++){let G=0;for(const[b,k]of g)G+=b[n][i]*k;let v=wall[i]*(.55+[.1,.05,.35][n])+G*(.25+wall[i]*5);
      if(s>=2)v=mix(v,.03+G*.2+.05*(s-2),min(1,s-2));else if(s<0)v=.16-s*.14+(s<-.93?.35:0)+G*.5;else if(s>0){const c=col[id[i]][n];v=mix(v,mix(c*1.05+.04,1,ss(.72,1,s)*.85)*(.5+.5*s)+G*.14,ss(0,.45,s))}o[i*3+n]=roll(v)}}
  return o};

S.holo=(F,p)=>{const{w,h,d,id,gx,gy,rgb,u}=F,N=w*h,o=new Float32Array(N*3),dk=bg(F)<.5,[A2,B2]=across(F,11),wide=blur(F.d,w,h,10*u);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=id[i];let c=rgb[k];
    if(!k){const v=dk?1:.97;const s=ss(6*u,0,d[i])*.25;put(o,i,(c[0]*v+.01)*(1-s),(c[1]*v+.01)*(1-s),(c[2]*v+.01)*(1-s));continue}
    const th=.5*atan2(B2[i],A2[i]),ok=ss(.25,.8,hypot(A2[i],B2[i])),th_=ss(3*u,14*u,wide[i]),cr=fbm(x/(70*u),y/(70*u),4),cr2=fbm(x/(22*u)+9,y/(22*u),3),z=p.crinkle/100*mix(.35,1,th_);
    const t=p.angle/360+mix(.5,abs(sin(th+.4)),ok)*mix(.3,.55,th_)+(x*.6+y)/(620*u)+rnd(k)*.35+(cr-.5)*1.1*z,f=hue(t*p.spectrum/50),s=pow(abs(sin(6.283*(t*.7+cr2*z))),6)*mix(.8,1,th_),l=.5+.5*sin(6.283*(t*1.3+.2)),e=ss(0,1.3*u,d[i]),sp=speck(x/u,y/u)*.5*l;
    for(let n=0;n<3;n++){let v=mix(mix(f[n],1,.46),.9,.12)*(.84+.28*l)+s*.42+sp;v=mix(v,v*(.25+c[n]*.95),p.tint/100);o[i*3+n]=roll(v)*mix(.55,1,e)}}
  return o};

const NP={Cosmic:['#1a0b4a','#7a3cff','#2fe6f0','#ff5fd2','#fff4ff'],Aurora:['#03223a','#0fb39a','#7dffb0','#4a7bff','#f2fff8'],Ember:['#2a0420','#d1185c','#ff7a2e','#ffd36b','#fff6e0'],Ice:['#08163e','#2c62ff','#58d6ff','#b9c8ff','#ffffff']};
S.nebula=(F,p)=>{const{w,h,d,id,u}=F,N=w*h,o=new Float32Array(N*3),E=new Float32Array(N*3),R=NP[p.palette].map(hex),m=p.moment/12;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=id[i];if(!k){const v=fbm(x/(300*u)+m,y/(300*u),3);put(o,i,.02+.05*v*R[1][0],.015+.05*v*R[1][1],.06+.10*v*R[1][2]);continue}
    const sx=x/(210*u),sy=y/(210*u),s=(rnd(k)-.5)*p.split/100*3,a=fbm(sx+m,sy+s,3),b=fbm(sx-m+5+a*1.6,sy+a*1.6+s,3);let t=cl((a*.45+b*.9-.28)*1.35)*(R.length-1);const q=min(R.length-2,floor(t)),f=ss(0,1,t-q),e=.72+.28*ss(0,3*u,d[i]);
    for(let n=0;n<3;n++){const v=mix(R[q][n],R[q+1][n],f)*e+.05;o[i*3+n]=v;E[i*3+n]=v*v}}
  glow(o,E,F,[[5,.35],[18,.4],[60,.45]],p.bloom/50*.8);for(let i=0;i<N*3;i++)o[i]=roll(o[i]);return o};

S.paper=(F,p)=>{const{w,h,u,rgb}=F,N=w*h,L=light(p.angle);let G=F;
  if(p.wobble){const id=new Uint16Array(N),a=p.wobble*u*.32;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const X=cl(round(x+(fbm(x/(34*u),y/(34*u),2)-.5)*a*5),0,w-1),Y=cl(round(y+(fbm(x/(34*u)+50,y/(34*u)+9,2)-.5)*a*5),0,h-1);id[y*w+x]=F.id[Y*w+X]}G=fields({art:F.art,w,h,u,id,hid:F.hid})}
  const{id,d}=G,H=new Float32Array(N),lv=F.rank.map((r,k)=>k?r+.45*rnd(k,2):0),s=p.height*u;for(let i=0;i<N;i++)H[i]=lv[id[i]]*s;
  const A=shadow(H,w,h,L,s*4.5,1.2*u+s*.12,.55),B=shadow(H,w,h,L,s*9,5*u+s*.3,.3),o=new Float32Array(N*3),Hs=blur(H,w,h,1.3*u),Hd=blur(H,w,h,2.5*u),[nx,ny]=normals(Hd,w,h);o.lab=id;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=id[i],c=rgb[k],kk=k*37;const f=fbm(x/(1.9*u)+kk,y/(1.9*u),2),f2=fbm((x+1)/(1.9*u)+kk,(y+1)/(1.9*u),2),fi=sm(x/(1.2*u)+kk,y/(7*u)),t=(f2-f)*.5+(fi-.5)*.07+(fbm(x/(160*u)+kk,y/(160*u),2)-.5)*.1;
    const sh=(1-.55*A[i])*(1-.34*B[i]);
    // cut edge: light catches the sheet's own edge where the neighbour is lower
    const nl=hypot(nx[i],ny[i])+1e-4,fc=(nx[i]*L[0]+ny[i]*L[1])/nl,e=cl((H[i]-Hs[i])/(.22*s))*ss(2.2*u,.3*u,d[i])*ss(0,.08,nl);
    for(let n=0;n<3;n++){let v=(c[n]*.93+.045)*(1+t*.75)*sh;v=mix(v,fc>0?mix(c[n],1,.75):c[n]*.6,e*(.35+.4*abs(fc)));o[i*3+n]=v}}
  return o};

function depthMap(F){if(F.depth)return F.depth;const{w,h,id}=F,N=w*h,cc=new Int32Array(N).fill(-1),q=new Int32Array(N);let n=0;const key=[];
  for(let s=0;s<N;s++){if(cc[s]>=0)continue;let a=0,b=0;q[b++]=s;cc[s]=n;const v=id[s];while(a<b){const i=q[a++],x=i%w;if(x&&cc[i-1]<0&&id[i-1]===v){cc[i-1]=n;q[b++]=i-1}if(x<w-1&&cc[i+1]<0&&id[i+1]===v){cc[i+1]=n;q[b++]=i+1}if(i>=w&&cc[i-w]<0&&id[i-w]===v){cc[i-w]=n;q[b++]=i-w}if(i<N-w&&cc[i+w]<0&&id[i+w]===v){cc[i+w]=n;q[b++]=i+w}}key.push(v);n++}
  const adj=Array.from({length:n},()=>new Set());for(let i=0;i<N-w;i++){if((i+1)%w&&cc[i]!==cc[i+1]){adj[cc[i]].add(cc[i+1]);adj[cc[i+1]].add(cc[i])}if(cc[i]!==cc[i+w]){adj[cc[i]].add(cc[i+w]);adj[cc[i+w]].add(cc[i])}}
  const D=new Int32Array(n).fill(-1),Q=[cc[0]];D[cc[0]]=0;for(let a=0;a<Q.length;a++)for(const b of adj[Q[a]])if(D[b]<0){D[b]=D[Q[a]]+1;Q.push(b)}
  const o=new Float32Array(N);for(let i=0;i<N;i++)o[i]=D[cc[i]];return F.depth=o}
S.relief=(F,p)=>{const{w,h,d,id,u,rgb}=F,N=w*h,D=depthMap(F),L=light(p.angle),H=new Float32Array(N),s=p.step*u,sg=p.way==='Carved in'?-1:1,T_=p.terrace*u;
  for(let i=0;i<N;i++){let v=min(D[i],9);if(id[i]&&p.terrace)v+=min(3,floor(d[i]/T_))*.6;H[i]=sg*v*s}
  const A=shadow(H,w,h,L,s*7,1.5*u,.5),B=shadow(H,w,h,L,s*16,7*u,.28),[nx,ny]=normals(blur(H,w,h,.8*u),w,h),o=new Float32Array(N*3),K=p.colour/100;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,c=rgb[id[i]],g=(fbm(x/(2*u),y/(2*u),2)-.5)*.07,lt=cl((nx[i]*L[0]+ny[i]*L[1])*.18,-.3,.22),sh=(1-.5*A[i])*(1-.42*B[i]),dp=sg<0?1-.035*min(D[i],9):.8+.03*min(D[i],8);
    for(let n=0;n<3;n++)o[i*3+n]=(mix([.93,.915,.89][n],c[n]*.9+.06,K)*dp+g+lt)*sh}
  return o};

S.emboss=(F,p)=>{const{w,h,d,id,u,rgb,box}=F,N=w*h,H=new Float32Array(N),L=light(p.angle),st=hex({White:'#f3f0ea',Black:'#1d1d1f',Kraft:'#bd9468',Blue:'#2b3f8c'}[p.stock]),dk=lum(st)<.3,foil=p.foil==='None'?'':F.order[{Main:0,Second:1,Accent:F.order.length-1}[p.foil]]||F.order[0];
  for(let i=0;i<N;i++){const r=7*u;H[i]=id[i]?ss(0,r,d[i])*p.depth*u:0}
  const Hb=blur(H,w,h,1.6*u);for(let y=0;y<h;y++)for(let x=0;x<w;x++)Hb[y*w+x]+=fbm(x/(2.4*u),y/(2.4*u),3)*.75*u;
  const[nx,ny]=normals(Hb,w,h),A=shadow(H,w,h,L,p.depth*u*2.4,2.5*u,.5),o=new Float32Array(N*3);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,l=nx[i]*L[0]+ny[i]*L[1],k=id[i];if(foil&&k&&F.art.cols[k-1]===foil&&d[i]>1.5*u){const t=.5+.5*sin((x*.7+y)/(95*u)+fbm(x/(60*u),y/(60*u),3)*5+l*3),v=.45+.65*t+pow(t,8)*.4+l*.5;put(o,i,v*1,v*.78,v*.45);continue}
    let v=1+l*(dk?1.1:.42)-.28*A[i];if(!dk&&v>1)v=1+.1*(1-exp(-(v-1)*6));const q=dk?1:.968;v*=q;put(o,i,st[0]*v+(dk?l*.12:0),st[1]*v+(dk?l*.12:0),st[2]*v+(dk?l*.13:0))}
  return o};

S.sticker=(F,p)=>{const{w,h,d,id,u,rgb}=F,N=w*h,o=new Float32Array(N*3),b=p.border*u,full=F.fill>.85,M=new Float32Array(N),m0=(x,y)=>{if(x<0||y<0||x>=w||y>=h)return 0;const i=y*w+x;if(full){const q=40*u,X=max(abs(x-w/2)-(w/2-q-30*u),0),Y=max(abs(y-h/2)-(h/2-q-30*u),0);return hypot(X,Y)<q?1:0}return id[i]||d[i]<b?1:0};
  const dr=[.7071,-.7071];let sm_=-1e9;for(let i=0;i<N;i++){M[i]=m0(i%w,i/w|0);if(M[i])sm_=max(sm_,(i%w)*dr[0]+(i/w|0)*dr[1])}
  {const c=blur(M,w,h,11*u);for(let i=0;i<N;i++)if(c[i]>.6)M[i]=1}
  // small gaps inside the border are white too
  {const q=new Int32Array(N),seen=new Uint8Array(N),most=pow(70*u,2);for(let s=0;s<N;s++){if(M[s]||seen[s])continue;let a=0,b=0,rim=0;q[b++]=s;seen[s]=1;while(a<b){const i=q[a++],x=i%w;if(!x||x===w-1||i<w||i>=N-w)rim=1;
    for(const j of[x?i-1:i,x<w-1?i+1:i,i>=w?i-w:i,i<N-w?i+w:i])if(!M[j]&&!seen[j]){seen[j]=1;q[b++]=j}}if(!rim&&b<most)for(let k=0;k<b;k++)M[q[k]]=1}}
  const fold=sm_-p.peel*u,on=p.peel>0,F1=new Float32Array(N),base=new Float32Array(N);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,s=x*dr[0]+y*dr[1];base[i]=M[i]&&!(on&&s>fold)?1:0;if(on&&s<=fold+6*u){const t=2*(fold-s);F1[i]=m0(round(x+t*dr[0]),round(y+t*dr[1]))&&t>-12*u?1:0}}
  const s1=blur(base,w,h,5*u),s2=blur(base,w,h,20*u),f1=blur(F1,w,h,12*u),edge=blur(base,w,h,1.5*u),ba=hex({Concrete:'#8d8f92',Kraft:'#b98f62',Black:'#17181b',Orange:'#f0561d'}[p.back]);
  const lab=o.lab=new Uint16Array(N);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,s=x*dr[0]+y*dr[1],oy=max(0,y-round(6*u)),j=oy*w+max(0,x-round(3*u)),j2=max(0,y-round(18*u))*w+max(0,x-round(8*u));
    if(F1[i]&&on){lab[i]=65535;const t=cl((fold-s)/(p.peel*u)),v=.97-.38*pow(1-t,3)+.12*sin(t*9)*(1-t)-.1*t;put(o,i,v,v,v*.985);continue}
    const fs=on?f1[min(N-1,i)]*.5:0;
    if(base[i]){const ink=id[i]&&d[i]>.5;lab[i]=ink?id[i]:65534;let c=ink||full?rgb[id[i]]:[.975,.975,.97];const g=(x*.55+y)/(560*u)+.25,bd=ss(.06,0,abs(g-floor(g)-.5)-.07)*.5+ss(.03,0,abs(g-floor(g)-.68)-.01)*.35;
      const H_=p.finish==='Holo'?hue((x+y*1.4)/(420*u)+fbm(x/(120*u),y/(120*u),3)*1.6):null,rim=(1-edge[i])*.5;
      for(let n=0;n<3;n++){let v=c[n];if(p.finish==='Gloss')v=v+bd*.34*(1.05-v*.6)+.02;else if(H_)v=mix(v,H_[n],ink?.28:.5)+bd*.25;else v=v*.96+(gr_(x/u,y/u)-.5)*.025;o[i*3+n]=(v-rim*.35)*(1-fs)}continue}
    const q=(fbm(x/(3*u),y/(3*u),4)-.5)*.16+(fbm(x/(170*u),y/(170*u),3)-.5)*.16,sh=1-.5*s1[j]*(1-base[i])-.28*s2[j2];for(let n=0;n<3;n++)o[i*3+n]=(ba[n]+q)*sh*(1-fs*.6)}
  return o};

S.wheat=(F,p)=>{const{w,h,u,rgb,id,d}=F,N=w*h,o=new Float32Array(N*3),H=new Float32Array(N),tear=new Float32Array(N),wr=p.wrinkle/50,ord=palette(F),wl=p.wall;
  const ridge=(x,y)=>{const a=fbm(x,y,4);return 1-abs(a*2-1)};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,X=x/u,Y=y/u;H[i]=u*wr*(pow(ridge(X/70+3,Y/210),9)*13+pow(ridge(X/190,Y/95+8),12)*12+fbm(X/36,Y/44,3)*5);
    const e=min(x,y,w-x,h-y)/u;tear[i]=fbm(X/150+21,Y/150,5)+.10*fbm(X/14,Y/14,3)+.35*exp(-e/38)-.14*ss(0,300,e)}
  const th=mix(.98,.56,p.tear/100),[nx,ny]=normals(blur(H,w,h,1.2*u),w,h),lab=o.lab=Uint16Array.from(id);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,X=x/u,Y=y/u,t=tear[i]-th,l=cl((nx[i]*-.6+ny[i]*-.75)*.55,-.4,.5),gr=(gr_(X,Y)-.5)*.05;
    if(t>0){lab[i]=65535;const deep=tear[i]>th+.085+.05*fbm(X/30,Y/30,2);let c;
      if(t<.016+.02*sm(X/9,Y/9))c=[.95,.93,.88].map(v=>v+gr+l*.4);
      else if(!deep){const xx=floor(x*.55+w*.3)%w,yy=floor(y*.55+h*.35)%h,k=id[yy*w+xx],q=ord[k%2?0:min(ord.length-1,2)],z=lum(rgb[k])>.45;c=(z?[.9,.85,.74]:mix3([.86,.42,.3],q,.45)).map(v=>v*(.78+.2*fbm(X/20,Y/20,3))+gr+l*.35)}
      else if(wl==='Brick'){const bh=46,bw=120,r=floor(Y/bh),bx=(X+(r&1)*60)/bw,mx=min((bx-floor(bx))*bw,bw-(bx-floor(bx))*bw,(Y/bh-r)*bh,bh-(Y/bh-r)*bh),v=.75+.4*rnd(floor(bx),r),n=fbm(X/5,Y/5,3)*.35+.75;c=mx<3.5?[.55*n,.52*n,.48*n]:[.56*v*n,.25*v*n,.19*v*n]}
      else{const n=.42+.34*fbm(X/90,Y/90,5)+.16*(fbm(X/3,Y/3,2)-.5);c=wl==='Hoarding'?[.17*n*2,.36*n*2,.42*n*2]:[n,n*.98,n*.95]}
      const s=.55+.45*ss(0,.05,t);for(let n=0;n<3;n++)o[i*3+n]=c[n]*s;continue}
    const c=rgb[id[i]],f=.9+.14*fbm(X/240,Y/240,3),rub=ss(.64,.8,fbm(X/50+80,Y/50,5))*.35;
    for(let n=0;n<3;n++)o[i*3+n]=(mix(c[n]*.9+.05,[.9,.87,.8][n],rub)*f+gr)*(1+l)+max(0,l)*.10}
  return o};
const mix3=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));

const MT={Gold:['#5a3208','#c98a24','#ffe08a','#fffbe6'],Nickel:['#2a2f38','#8f98a6','#e3e8ef','#ffffff'],Black:['#050506','#1b1c20','#4a4d55','#cfd3dc'],Copper:['#3e140a','#b05a35','#ffb58c','#fff0e4']};
S.enamel=(F,p)=>{const{w,h,d,id,u,rgb}=F,N=w*h,R=p.ridge*u/2,o=new Float32Array(N*3),H=new Float32Array(N),M=MT[p.metal].map(hex),mg=26*u,rc=60*u,bd=new Float32Array(N);
  const met=t=>{t=cl(t)*3;const k=min(2,floor(t));return mix3(M[k],M[k+1],t-k)};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,X=max(abs(x-w/2)-(w/2-mg-rc),0),Y=max(abs(y-h/2)-(h/2-mg-rc),0),e=rc-hypot(X,Y)+min(0,0);bd[i]=e;
    const q=min(d[i],abs(e-R*2.2)<R*2.2?0:1e9),a=d[i]<R&&d[i]>=0?sqrt(1-pow(d[i]/R,2)):0,b=e>0&&e<R*4.4?sqrt(max(0,1-pow((e-R*2.2)/(R*2.2),2))):0;H[i]=e<=0?0:max(a*R*1.1,b*R*1.6)+2}
  const[nx,ny]=normals(blur(H,w,h,1.1*u),w,h),pin=bd.map(v=>v>0?1:0),sb=blur(pin,w,h,16*u),lab=o.lab=new Uint16Array(N),sx=blur(F.gx,w,h,2.5*u),sy=blur(F.gy,w,h,2.5*u);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,e=bd[i];if(e<=0){const j=max(0,y-round(14*u))*w+x,v=(.9+(fbm(x/(2*u),y/(2*u),2)-.5)*.06)*(1-.5*sb[j]);put(o,i,v,v*.985,v*.955);continue}
    const ed=min(d[i],e<R*4.4?0:1e9),lt=(-nx[i]*.55-ny[i]*.85);
    lab[i]=ed<R?65535:id[i]+1;if(ed<R){const t=.42+lt*.62+.10*sin((x+y)/(70*u));const c=met(t);put(o,i,c[0],c[1],c[2]);continue}
    const c=rgb[id[i]],q=min(d[i],e-R*4.4)-R,men=exp(-q/(5*u)),sh=ss(5*u,0,q)*cl(sy[i]*.7+sx[i]*.4)*.55,g=p.gloss/100,a=(x*.5+y)/(h*.62),bn=ss(.10,.06,abs(a-.62))*.20+ss(.03,.01,abs(a-.82))*.14,rf=men*cl(-sy[i]*.8-sx[i]*.5)*.55,sp=(gr_(x/u/1.3,y/u/1.3)-.5)*.012;
    for(let n=0;n<3;n++){let v=c[n]*.9+.03;v=v*(1-sh)+rf*g+bn*g*(.5+.5*(1-v))+sp;o[i*3+n]=v}}
  return o};

function lic(F,len,sc,DX,DY){const{w,h,id}=F,N=w*h,o=new Float32Array(N);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,me=id[i];if(!me)continue;let s=0,c=0;for(let sg=1;sg>-2;sg-=2){let X=x,Y=y,a=DX[i]*sg,b=DY[i]*sg;for(let k=sg>0?0:1;k<len;k++){const q=(Y|0)*w+(X|0);if(X<0||Y<0||X>=w||Y>=h||id[q]!==me)break;s+=sm(X/sc+me*31,Y/sc);c++;const dt=DX[q]*a+DY[q]*b,m=dt<0?-1:1;if(abs(dt)>.2){a=DX[q]*m;b=DY[q]*m}X+=a;Y+=b}}o[i]=c?s/c:.5}return o}
S.stitch=(F,p)=>{const{w,h,d,id,gx,gy,u,rgb,box}=F,N=w*h,o=new Float32Array(N*3),B=rgb[0],cap=46*u,H=new Float32Array(N);
  if(p.type!=='Satin'){ // looped or cut pile: one tuft per jittered cell
    const big=p.type==='Chenille',cs=(big?13:6.5)*u*(150-p.density)/100,rw=rgb;for(let i=0;i<N;i++)H[i]=id[i]?tube(min(1,d[i]/(16*u)))*(big?14:9)*u:0;const A=shadow(H,w,h,[-.5,-.86],26*u,3*u,.6);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!id[i]&&p.type==='Chenille'){const v=fabric(x,y,u,0)*(1-.6*A[i]);put(o,i,(B[0]+.02)*v,(B[1]+.02)*v,(B[2]+.02)*v);continue}
      const cx=floor(x/cs),cy=floor(y/cs);let b=1e9,bx=0,by=0,X0=0,Y0=0;for(let a=-1;a<2;a++)for(let c=-1;c<2;c++){const X=(cx+a+.5+.75*(rnd(cx+a,cy+c)-.5))*cs,Y=(cy+c+.5+.75*(rnd(cy+c,cx+a+9)-.5))*cs,q=hypot(x-X,y-Y);if(q<b){b=q;bx=cx+a;by=cy+c;X0=X;Y0=Y}}
      const j=cl(round(Y0),0,h-1)*w+cl(round(X0),0,w-1),k=id[j],c=rgb[k],t=b/(cs*.72),dm=sqrt(max(0,1-t*t)),dx=(x-X0)/cs,dy=(y-Y0)/cs,lt=-dx*.5-dy*.8,r=rnd(bx,by+4),f=gr_(x/u*1.3,y/u*1.3)-.5,eg=ss(0,12*u,d[j]),tw=big?.10*sin(atan2(dy,dx)*3+t*9+r*6):.16*f;
      const v=(.34+.62*dm+lt*.5+(r-.5)*.22+tw+f*.10)*(.72+.28*eg)*(1-.45*A[i]);for(let n=0;n<3;n++)o[i*3+n]=(c[n]*.92+.035)*v*1.12+max(0,lt*dm)*.10}
    return o}
  const[A2,B2]=across(F,1.5);
  const DX=new Float32Array(N),DY=new Float32Array(N),turn=(i,k)=>{if(box[k][5]>cap){const a=(rnd(k,7)*6|0)*PI/6+.35;return[cos(a),sin(a)]}const t=.5*atan2(B2[i],A2[i]);return[cos(t),sin(t)]};
  for(let i=0;i<N;i++)if(id[i]){const q=turn(i,id[i]);DX[i]=q[0];DY[i]=q[1]}
  const sc=mix(3.4,1.7,p.density/100)*u,R=lic(F,round(14*u),sc,DX,DY);
  for(let i=0;i<N;i++){const k=id[i];H[i]=k?tube(min(1,d[i]/min(box[k][5],20*u)))*9*u:0}
  const Hb=blur(H,w,h,1.3*u),A=shadow(Hb,w,h,[-.5,-.86],20*u,2.5*u,.6),Hc=new Float32Array(N);for(let i=0;i<N;i++)Hc[i]=Hb[i]+(id[i]?cl((R[i]-.5)*3.2,-1,1)*1.7*u:0);
  const[nx,ny]=normals(Hc,w,h),fb=p.fabric;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=id[i];if(!k){let v=fb==='Felt'?.9+.3*(fbm(x/(2.2*u),y/(2.2*u),3)-.5)+.12*(sm(x/(1*u),y/(5*u))-.5):fb==='Denim'?.72+.42*(((x+y)/(4.5*u)%1+1)%1)*(.7+.5*wn(x/(2*u),y/(9*u))):fabric(x,y,u);const c=fb==='Denim'&&lum(B)<.2?[.10,.15,.30]:B;v*=1-.62*A[i];put(o,i,c[0]*v+.015,c[1]*v+.015,c[2]*v+.02);continue}
    const c=rgb[k],q=[DX[i],DY[i]],th=cl((R[i]-.5)*3.6,-1,1),l=-nx[i]*.45-ny[i]*.75,an=pow(1-abs(q[0]*.55+q[1]*-.83),2),m=box[k][5],sh=.66+l*.36+th*.17+an*.22*p.sheen/50,sp=pow(cl(l*.55+.45+th*.2),5)*an*p.sheen/80,jag=ss(0,2.2*u,d[i]+th*1.2*u);
    for(let n=0;n<3;n++)o[i*3+n]=mix(B[n]*.35,(c[n]*.93+.04)*sh*1.12+sp*.5,jag)}
  return o};

S.vinyl=(F,p)=>{const{w,h,u,rgb}=F,N=w*h,g=p.squash*u,id=new Uint16Array(N);for(let i=0;i<N;i++)id[i]=F.id[i]||(F.d[i]<g?F.near[i]:0);const G=fields({art:F.art,w,h,u,id,hid:F.hid}),{d,box}=G,H=new Float32Array(N),mx=70*u;
  for(let i=0;i<N;i++){const k=id[i];if(k){const b=min(mx,box[k][5]);H[i]=pow(tube(min(1,d[i]/b)),1.05)*b}}
  const Hb=blur(H,w,h,3.5*u),[nx,ny]=normals(Hb,w,h,p.inflate/60),A=shadow(Hb,w,h,[-.45,-.89],60*u,9*u,.55),O=blur(H,w,h,13*u),o=new Float32Array(N*3),B=rgb[0],gl=p.gloss/100,dk=bg(F)<.25,sp_=spill(F,14,id);o.lab=id;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=id[i];if(!k){const v=(1-.6*A[i])*(1.06-.3*hypot(x/w-.5,y/h-.4));for(let n=0;n<3;n++)o[i*3+n]=(B[n]*(dk?1.3:1)+(dk?.05:0))*v+sp_[n][i]*.2;continue}
    const X=nx[i],Y=ny[i],z=1/sqrt(1+X*X+Y*Y),l=(-X*.42-Y*.62)*z+z*.66,ao=ss(-.25,.5,d[i]/min(mx,box[k][5])),wr=cl(.38+.68*l),s1=pow(cl((-X*.36-Y*.56)*z+z*.745),mix(5,26,gl)),s2=pow(cl((X*.5-Y*.1)*z+z*.6),40)*.25,rim=pow(1-z,3)*.28,c=rgb[k];
    const thru=ss(.55,0,d[i]/min(mx,box[k][5])),mc=max(...c,.3);
    for(let n=0;n<3;n++){const q=c[n]*.9+.05,sub=mix(q*q*.75,q,wr),sat=q*mix(.55,1.1,c[n]/mc);o[i*3+n]=roll(mix(sub*mix(.74,1.05,ao)*(.7+.46*wr),sat*(.62+.5*wr),thru*.55)+(s1*mix(.22,.5,gl)+s2*gl*.6+rim*.45)*(.75+.25*q))}}
  return o};

S.extrude=(F,p)=>{const{w,h,d,id,u,rgb}=F,N=w*h,o=base(F),L=light(p.angle),dep=round(p.depth*u),full=F.fill>.85,lv=F.rank.map((r,k)=>full?r/F.order.length:k?1:0),B=rgb[0],dk=bg(F)<.3;
  const[A2,B2]=across(F,4),lab=o.lab=Uint16Array.from(id);
  const sc=hex({Ink:'#0b0b14',White:'#ffffff',Red:'#ff3b30',Blue:'#1f3bff'}[p.side]||'#000000');
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,me=lv[id[i]];let best=0,bk=0,bj=0;
    for(let k=1;k<=dep;k++){const X=round(x-L[0]*k),Y=round(y-L[1]*k);if(X<0||Y<0||X>=w||Y>=h)break;const j=Y*w+X,q=id[j];if(lv[q]>me&&k<=dep*(full?lv[q]-me:1)){best=k;bk=q;bj=j;break}}
    if(best){const c=rgb[bk],t=best/dep,j=bj,ax=ss(-.9,.9,A2[j]),s=mix(.4,.62,ax)*(1-.35*t);lab[i]=40000+bk;const own=p.side==='Own colour';for(let n=0;n<3;n++){const v=own?c[n]*s:mix(sc[n]*.75,sc[n],ax);o[i*3+n]=p.fade==='On'?mix(v,rgb[id[i]][n],ss(.1,1,t)):v}}
    else if(id[i]&&p.line){const e=ss(p.line*u+1,p.line*u,d[i]);for(let n=0;n<3;n++)o[i*3+n]=mix(o[i*3+n],mix(rgb[id[i]][n],1,.55),e)}}
  return o};

// ===== PRINT =====
const PAP={Cream:'#f4ecd9',White:'#f8f8f6',Grey:'#d9d7d0',Yellow:'#ffe14a',Pink:'#ffb9cf',Black:'#131316'};
const INK={'Pink, blue, yellow':['#0078bf','#ff48b0','#ffe800'],'Red, teal, orange':['#00838a','#f15060','#ffb511'],'Violet, orange, green':['#765ba7','#ff6c2f','#00a95c'],'Blue and red':['#2541c8','#ff3a3a',null]};
// background becomes bare paper so dark artwork doesn't flood the sheet
function knock(rgb,F,on){const{w,h,id}=F,o=Float32Array.from(rgb);const sw=F.flat&&bg(F)<.35,B=F.rgb[0];if(on&&F.fill<.85)for(let i=0;i<w*h;i++)if(id[i]){if(sw&&lum(F.rgb[id[i]])>.8)put(o,i,B[0],B[1],B[2])}else{const m=ss(0,2,F.d[i]);for(let n=0;n<3;n++)o[i*3+n]=mix(o[i*3+n],1,m)}return o}
const at=(a,w,h,x,y,n)=>a[(cl(y|0,0,h-1)*w+cl(x|0,0,w-1))*3+n];
const fibre=(x,y,u)=>(fbm(x/(2*u),y/(2*u),3)-.5)*.07+(fbm(x/(200*u),y/(200*u),2)-.5)*.04;
P.riso=(rgb,F,p)=>{const{w,h,u}=F,N=w*h,o=new Float32Array(N*3),pa=hex(PAP[p.paper]),K=INK[p.inks],a=knock(rgb,F,p.knock==='Yes');for(let i=0;i<N;i++){const f=fibre(i%w,i/w|0,u);put(o,i,pa[0]+f,pa[1]+f,pa[2]+f)}
  const m=p.miss*u,off=[[0,0],[m,-m*.6],[-m*.7,m*.8]];[2,1,0].forEach(c=>{if(!K[c])return;const I=hex(K[c]);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,X=x-off[c][0]+(y-h/2)*.0016*(c-1)*p.miss*.3,Y=y-off[c][1];if(X<0||Y<0||X>=w||Y>=h)continue;
      const r=at(a,w,h,X,Y,0),g=at(a,w,h,X,Y,1),b=at(a,w,h,X,Y,2);let v=1-[r,g,b][c];const mn=1-max(r,g,b);if(c===2)v=max(0,v-mn*.8);if(c===1)v=v*(1-mn*.35);v=ss(.06,.9,v);if(v<=.01)continue;
      const gr=((gr_(x/u*.9+c*91,y/u*.9)-.5)*(big?0.8:1)+.5)*.65+sm(x/(2.1*u)+c*40,y/(2.1*u))*.35,bl=fbm(x/(130*u)+c*9,y/(130*u),3),t=v*1.12-p.grain/100*.55*(1-v*.55)*1.0,co=cl(ss(gr-.12,gr+.12,t+.05)*(.86+.2*bl)-(big?ss(1.06,1.16,gr_(x/u+c*17,y/u+9)):speck(x/u+c*17,y/u+9))*.5);for(let n=0;n<3;n++)o[i*3+n]*=mix(1,I[n],co*.96)}});
  return o};
P.halftone=(rgb,F,p)=>{const{w,h,u}=F,N=w*h,o=new Float32Array(N*3),pa=hex(PAP[p.paper]),cs=p.cell*u,a=knock(rgb,F,p.knock==='Yes'),b=blur3(a,w,h,cs*.16),f={Dot:0,Line:1,Square:2}[p.shape];
  const pl=p.mode==='CMYK'?[[0,15,'#00a3e0'],[1,75,'#e6007e'],[2,0,'#ffe500'],[3,45,'#16161a']]:p.mode==='Duotone'?[[5,15,'#ff4f7b'],[4,p.angle,'#1b2a8a']]:[[4,p.angle,'#111114']];
  for(let i=0;i<N;i++){const q=fibre(i%w,i/w|0,u)*.7;put(o,i,pa[0]+q,pa[1]+q,pa[2]+q)}
  for(const[c,an,ink]of pl){const t=an*PI/180,C_=cos(t),S_=sin(t),I=hex(ink),s=c===2?cs*.9:cs;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const U_=(x*C_+y*S_)/s,V=(-x*S_+y*C_)/s,cu=f===1?U_:floor(U_)+.5,cv=floor(V)+.5,X=(cu*C_-cv*S_)*s,Y=(cu*S_+cv*C_)*s,j=cl(Y|0,0,h-1)*w+cl(X|0,0,w-1);
      const r=cl(b[0][j]),g=cl(b[1][j]),bb=cl(b[2][j]),mx=max(r,g,bb);let v;if(c<3){v=1-[r,g,bb][c];v=max(0,v-(1-mx)*.75)}else if(c===3)v=pow(1-mx,1.5);else v=1-(.299*r+.587*g+.114*bb);if(c===5)v=cl(v*1.35);
      if(v<.025)continue;const du=U_-cu,dv=V-cv;const q=f===0?hypot(du,dv):f===1?abs(dv):max(abs(du),abs(dv)),R=f===0?sqrt(v/PI)*1.12+max(0,v-.72)*.5:f===1?v*.5:sqrt(v)*.5,co=ss(.8/cs,-.8/cs,q-R)*(.93+.1*sm(x/(3*u),y/(3*u))),i=y*w+x;for(let n=0;n<3;n++)o[i*3+n]*=mix(1,I[n],co)}}
  return o};
P.letter=(rgb,F,p)=>{const{w,h,u,id,d}=F,N=w*h,o=new Float32Array(N*3),pa=hex(PAP[p.paper]),a=knock(rgb,F,p.knock==='Yes'),H=new Float32Array(N);for(let i=0;i<N;i++)H[i]=id[i]?-ss(0,5*u,d[i])*p.press*u*.55:0;const[nx,ny]=normals(blur(H,w,h,1.5*u),w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,X=x/u,Y=y/u,bt=(fbm(X/7,Y/7,3)-.5)*5,l=-nx[i]*.5-ny[i]*.8,f=fibre(x,y,u)*1.3;
    const wp=fbm(X/260,Y/70,2)*7,gr=pow(.5+.5*sin((X/15+wp+fbm(X/8,Y/260,3)*5)),3),sp=fbm(X/4.2,Y/4.2,3),cv=p.ink/100;let co=ss(.9,.35,sp*.62+gr*p.grain/100*.52-cv*.42+.12*fbm(X/90,Y/90,3));
    if(id[i]){co*=ss(.2*u,1.6*u,d[i]+bt*u*.35);co=max(co,ss(4.5*u,2*u,d[i])*ss(.4*u,1.4*u,d[i]+bt*u*.3)*.9)}else if(F.fill<.85&&p.knock!=='Yes')co=max(co,.3);
    for(let n=0;n<3;n++){const ink=a[i*3+n]*.9+.03;o[i*3+n]=mix(pa[n]+f,ink*(pa[n]+.04)+f*.5,a[i*3]+a[i*3+1]+a[i*3+2]>2.97?0:co*.97)+l*.34}}
  return o};
P.xerox=(rgb,F,p)=>{const{w,h,u}=F,N=w*h,pa=hex(PAP[p.paper]),tn=hex({Black:'#141416',Blue:'#1b2f9e',Red:'#c5202b'}[p.toner]),o=new Float32Array(N*3),a=knock(rgb,F,p.knock==='Yes');let L=new Float32Array(N);const G=p.gens;
  const y0=h*.58,yh=h*.17,dr=p.drag*u;for(let y=0;y<h;y++){const t=(y-y0)/yh,k=t>0&&t<1?sin(t*PI):0,sx=k*dr*(.55+.45*sin(t*8))+(k?(sm(y/(2*u),3)-.5)*dr*.16:0),sy=k*dr*.5;for(let x=0;x<w;x++)L[y*w+x]=.299*at(a,w,h,x-sx,y-sy,0)+.587*at(a,w,h,x-sx,y-sy,1)+.114*at(a,w,h,x-sx,y-sy,2)}
  {let a=9,b=0;for(const c of F.rgb){a=min(a,lum(c));b=max(b,lum(c))}const g=bg(F)<.4&&p.knock!=='Yes'?1.9:1;for(let i=0;i<N;i++)L[i]=cl((L[i]-a)/(b-a+.01)*g)}
  // mid greys break into coarse copier grain, each generation blurs then hardens
  for(let g=0;g<G;g++){L=blur(L,w,h,(.5+g*.22)*u);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,n=g?(fbm(x/(2.3*u)+g*9,y/(2.3*u),2)-.5)*.3:(gr_(x/u*.55,y/u*.55)*.5+sm(x/(2.4*u),y/(2.4*u))*.5-.5)*.9;L[i]=ss(.5-.42/(g+1.2),.5+.42/(g+1.2),L[i]+n+(p.contrast-50)/400)}}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,X=x/u,Y=y/u,e=min(x,y,w-x,h-y)/u;let k=1-L[i];k*=.84+.2*fbm(X/120,Y/16,3)-ss(.61,.75,fbm(X/3,Y/3,2))*.4;k=max(k,ss(.945,.985,sm(X/2.2+7,Y/2.2))*.85,exp(-e/(5+9*sm(X/40,Y/40)))*.9,sm(X/3,4)>.965&&sm(X/3,Y/300)>.4?.28:0);k=cl(k+(fbm(X/60,Y/60,4)-.5)*.07);const f=fibre(x,y,u);for(let n=0;n<3;n++)o[i*3+n]=mix(pa[n]+f,tn[n]+.02,k)}
  return o};

// ===== SCREEN =====
C.crt=(rgb,F,p)=>{const{w,h,u}=F,N=w*h,o=new Float32Array(N*3),q=(100-p.signal)/100,cv=p.curve/100*.22,sl=5*u,bl=max(1,round(p.bleed*u)),t=new Float32Array(N*3),Y_=new Float32Array(N),I_=new Float32Array(N),Q_=new Float32Array(N);
  for(let i=0;i<N;i++){const r=rgb[i*3],g=rgb[i*3+1],b=rgb[i*3+2];Y_[i]=cl(.299*r+.587*g+.114*b,0,1.3);I_[i]=.596*r-.274*g-.322*b;Q_[i]=.211*r-.523*g+.312*b}
  for(let y=0;y<h;y++){const o_=y*w,ry=floor(y/sl),tr=exp(-pow((y/h-.79)/.022,2))*q*2,jit=((sm(ry*.33,5)-.5)*16*q+(wn(ry,7)-.5)*3*q+(sm(ry*.9,2)-.3)*90*tr)*u;let ci=0,cq=0;const k=1/(bl*1.2);
    for(let x=0;x<w;x++){const X=cl(x-jit|0,0,w-1),j=o_+X,jc=o_+cl(X-round(bl*.3),0,w-1);ci+=(I_[jc]-ci)*k;cq+=(Q_[jc]-cq)*k;const L=Y_[j]*.8+.28*Y_[o_+max(0,X-2)]-.1*Y_[o_+max(0,X-round(8*u))]+(wn(x/(2.5*u)+ry*13,ry)-.5)*.34*q+tr*(wn(x/(7*u),ry)>.62?.5:0);t[(o_+x)*3]=L+.956*ci*1.15+.621*cq*1.15;t[(o_+x)*3+1]=L-.272*ci*1.15-.647*cq*1.15;t[(o_+x)*3+2]=L-1.106*ci*1.15+1.703*cq*1.15}}
  const g=blur3(t,w,h,9*u),g2=blur3(t,w,h,40*u),ms=3*u;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,a=x/w*2-1,b=y/h*2-1,r=1+cv*(a*a+b*b)*.5,A=a*r*(1-cv*.12),B=b*r*(1-cv*.12),m=max(abs(A),abs(B)),cr=cl((1-max(abs(A),abs(B)))*26);if(m>=1){const v=.035+.03*ss(1.12,1,m);put(o,i,v,v,v*1.1);continue}
    const fX=(A+1)/2*(w-1),fY=(B+1)/2*(h-1),X=fX|0,Y=fY|0,j=Y*w+X,jx=X<w-1?1:0,jy=Y<h-1?w:0,s=.5+.5*cos(Y/sl*6.283),c=floor(x/ms)%3;for(let n=0;n<3;n++){const v=mix(mix(t[j*3+n],t[(j+jx)*3+n],fX-X),mix(t[(j+jy)*3+n],t[(j+jx+jy)*3+n],fX-X),fY-Y)*.93,l=cl(v);o[i*3+n]=roll((v*mix(.42+.45*l,1.12,s)*(c===n?1.14:.78)+max(0,g[n][j])*.28+max(0,g2[n][j])*.22+.012)*cr*(1.08-.38*(a*a+b*b)*.6)+.03*ss(.35,0,hypot(a+.55,b+.62)))}}
  return o};

// ===== WEAR =====
W.worn=(rgb,F,p)=>{const{w,h,u}=F,N=w*h,o=new Float32Array(N*3),ag=p.age/100,fd=p.fade/100,[fx,fy]={None:[0,0],Half:[0,1],Quarter:[1,1],Poster:[1,3]}[p.folds],pp=[.94,.90,.81];
  const rings=Array.from({length:p.rings},(_,i)=>[w*(.2+.6*rnd(i,31)),h*(.2+.65*rnd(i,57)),(78+14*rnd(i,3))*u]);
  const lines=[];for(let i=1;i<=fx;i++)lines.push([0,i*w/(fx+1)]);for(let i=1;i<=fy;i++)lines.push([1,i*h/(fy+1)]);
  const sc=[];for(let i=0;i<34*ag;i++)sc.push([rnd(i,71)*w,rnd(i,72)*h,(rnd(i,73)-.5)*1.1+(rnd(i,74)>.7?1.57:0),(40+260*rnd(i,75))*u,.3+.7*rnd(i,76)]);
  const sb=new Float32Array(N);for(const[x0,y0,a,l,v]of sc)for(let t=0;t<l;t+=.5){const x=x0+cos(a)*t+sin(t/(60*u))*3*u|0,y=y0+sin(a)*t|0;if(x>=0&&y>=0&&x<w-1&&y<h-1&&wn(t/(5*u),l)>.25){sb[y*w+x]=max(sb[y*w+x],v*sin(t/l*PI));if(u>.7)for(let k=1;k<=max(1,round(u*.8));k++)if(x+k<w)sb[y*w+x+k]=max(sb[y*w+x+k],v*.6*sin(t/l*PI))}}
  const sb_=big?blur(sb,w,h,.3*u):sb;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,X=x/u,Y=y/u;let rub=0,lt=0;
    for(const[v,c]of lines){const wob=(fbm(X/40+c,Y/40,2)-.5)*5*u,q=((v?y:x)-c-wob)/u,a=abs(q),n=fbm(X/5,Y/5,3);rub=max(rub,ss(5+9*n,0,a)*ss(.28,.62,n+.5*ag-.06+ss(2,0,a)*.5));lt+=(q<0?1:-1)*exp(-a/26)*.085+(a<1.3?.05:0)}
    if(fx&&fy){for(const[v,c]of lines)if(!v)for(const[v2,c2]of lines)if(v2){const q=hypot(x-c,y-c2)/u;rub=max(rub,ss(26,6,q+18*(fbm(X/9,Y/9,3)-.3)))}}
    const e=min(x,y,w-x,h-y)/u,n1=fbm(X/26,Y/26,5),n2=fbm(X/5+50,Y/5,3);rub=max(rub,ss(10+26*ag,0,e+30*(n1-.35))*.95,ss(.74-.16*ag,.80-.13*ag,n1*.55+n2*.45)*.75,sb_[i]*.85);
    let st=0;for(const[a,b,r]of rings){const q=abs(hypot(x-a,y-b)-r)/u,an=sm(atan2(y-b,x-a)*2.2+20,a);st=max(st,(ss(5,1,q)*.55+ss(13,3,q)*.2)*(.35+.9*an))}
    const g=(gr_(X,Y)-.5)*.07+(fbm(X/3,Y/3,2)-.5)*.05,yl=fd*(.75+.5*fbm(X/300,Y/300,2));const r=cl(rgb[i*3]),G=cl(rgb[i*3+1]),b=cl(rgb[i*3+2]),l=.299*r+.587*G+.114*b;
    [r,G,b].forEach((v,n)=>{v=mix(v,l,yl*.35);v=v*(1-yl*.26)+yl*[.235,.195,.13][n];v=mix(v,pp[n]+g*2,rub*.9);v*=1-st*[.45,.62,.78][n];o[i*3+n]=v*(1+lt)+g})}
  return o};

// slider: [key,label,min,max,default]  choice: [key,label,[options],default]
const KN=['knock','Bare paper background',['Yes','No'],'Yes'],ANG=(d=125)=>['angle','Light angle',0,360,d];
const FX=[
 {id:'chrome',n:'80s Chrome',slot:'S',art:'neon',p:[['bevel','Bevel',6,70,34],['horizon','Horizon',25,75,50],['tint','Keep my colours',0,100,45],['glints','Star glints',0,12,6]]},
 {id:'airbrush',n:'Airbrush',slot:'S',art:'purple',p:[['spray','Spray grain',0,100,45],['high','Highlight',0,100,85],ANG(115)]},
 {id:'neon',n:'Neon Tube',slot:'S',art:'purple',p:[['width','Tube width',2,16,7],['glow','Glow',0,200,100],['unlit','Unlit tubes %',0,60,12]]},
 {id:'holo',n:'Holo Foil',slot:'S',art:'tiles',p:[['spectrum','Spectrum',10,120,50],['angle','Tilt',0,360,40],['crinkle','Crinkle',0,100,35],['tint','Keep my colours',0,100,0]]},
 {id:'nebula',n:'Nebula Glow',slot:'S',art:'diamond',p:[['palette','Palette',Object.keys(NP),'Cosmic'],['moment','Moment',0,100,20],['split','Shift per part',0,100,45],['bloom','Bloom',0,100,45]]},
 {id:'paper',n:'Paper Cutout',slot:'S',art:'grid',p:[['height','Sheet height',1,14,6],['wobble','Hand-cut wobble',0,20,4],ANG(130)]},
 {id:'relief',n:'Stepped Relief',slot:'S',art:'totem',p:[['step','Step depth',1,12,5],['way','Direction',['Built up','Carved in'],'Built up'],['terrace','Terraces in shapes',0,40,0],['colour','Keep my colours',0,100,0],ANG(135)]},
 {id:'emboss',n:'Blind Emboss',slot:'S',art:'sand',p:[['depth','Depth',1,16,6],['stock','Paper',['White','Black','Kraft','Blue'],'White'],['foil','Gold foil on',['None','Main','Second','Accent'],'None'],ANG(130)]},
 {id:'sticker',n:'Die-cut Sticker',slot:'S',art:'neon',p:[['border','White border',4,70,26],['peel','Peel',0,420,210],['finish','Finish',['Gloss','Matt','Holo'],'Gloss'],['back','Stuck to',['Orange','Concrete','Kraft','Black'],'Orange']]},
 {id:'wheat',n:'Wheatpaste',slot:'S',art:'grid',p:[['wrinkle','Wrinkles',0,100,50],['tear','Torn away',0,100,48],['wall','Wall',['Brick','Concrete','Hoarding'],'Brick']]},
 {id:'enamel',n:'Hard Enamel',slot:'S',art:'grid',p:[['metal','Metal',Object.keys(MT),'Gold'],['ridge','Ridge width',3,16,7],['gloss','Gloss',0,100,70]]},
 {id:'stitch',n:'Stitched',slot:'S',art:'neon',p:[['type','Stitch',['Satin','Chenille','Tufted rug'],'Satin'],['density','Thread density',0,100,55],['sheen','Thread sheen',0,100,55],['fabric','Fabric',['Canvas','Felt','Denim'],'Canvas']]},
 {id:'vinyl',n:'Soft Vinyl',slot:'S',art:'ice',p:[['inflate','Inflation',20,110,62],['squash','Squash together',0,16,5],['gloss','Gloss',0,100,60]]},
 {id:'extrude',n:'Block Extrude',slot:'S',art:'retro',p:[['depth','Depth',4,160,30],['angle','Direction',0,360,315],['side','Side colour',['Own colour','Ink','White','Red','Blue'],'Own colour'],['fade','Fade out',['Off','On'],'Off'],['line','Edge line',0,5,0]]},
 {id:'riso',n:'Riso',slot:'P',art:'waves',p:[['inks','Inks',Object.keys(INK),'Pink, blue, yellow'],['miss','Misalignment',0,16,5],['grain','Grain',0,100,45],['paper','Paper',Object.keys(PAP).slice(0,5),'Cream'],KN]},
 {id:'halftone',n:'Halftone',slot:'P',art:'purple',p:[['mode','Inks',['CMYK','Duotone','Mono'],'CMYK'],['cell','Dot size',5,32,11],['shape','Shape',['Dot','Line','Square'],'Dot'],['angle','Angle',0,90,45],['paper','Paper',Object.keys(PAP).slice(0,5),'White'],KN]},
 {id:'letter',n:'Letterpress',slot:'P',art:'ice',p:[['ink','Ink coverage',0,100,50],['grain','Wood grain',0,100,65],['press','Impression',0,12,5],['paper','Paper',Object.keys(PAP).slice(0,5),'Cream'],KN]},
 {id:'xerox',n:'Xerox',slot:'P',art:'tiles',p:[['gens','Copies of copies',1,6,3],['drag','Scanner drag',0,160,60],['contrast','Exposure',0,100,50],['toner','Toner',['Black','Blue','Red'],'Black'],['paper','Paper',Object.keys(PAP).slice(0,5),'White'],['knock','Bare paper background',['Yes','No'],'No']]},
 {id:'crt',n:'CRT / VHS',slot:'C',art:'rug',p:[['signal','Signal quality',0,100,72],['curve','Screen curve',0,100,45],['bleed','Colour bleed',1,40,12]]},
 {id:'worn',n:'Worn',slot:'W',art:'retro',p:[['age','Scuffs',0,100,50],['folds','Folds',['Poster','Quarter','Half','None'],'Poster'],['fade','Sun fade',0,100,55],['rings','Cup rings',0,4,1]]}
];
const by=Object.fromEntries(FX.map(f=>[f.id,f])),def=id=>Object.fromEntries(by[id].p.map(q=>[q[0],q[q.length-1]]));
function render(F,stack,onStep,transparent=false){let c=null;big=F.u>1.2;F.flat=!stack.some(s=>by[s.id].slot==='S');const R={S,P,C,W},N=F.w*F.h;
  let alpha=null;const edges=(o,lab)=>{if(transparent){alpha=new Float32Array(N);for(let i=0;i<N;i++)alpha[i]=lab[i]?1:0}return smooth(o,lab,F.w,F.h,alpha)};
  for(const{id,p}of stack){onStep?.(id);const f=by[id],a={...def(id),...p};
    if(f.slot==='S'){c=S[id](F,a);c=edges(c,c.lab||F.id)}else c=R[f.slot][id](c||edges(base(F),F.id),F,a)}
  c=c||edges(base(F),F.id);
  // a touch of noise when rounding to 8 bits, so dark glows don't band
  const o=new Uint8ClampedArray(N*4);for(let i=0,j=0,n=0;i<c.length;i+=3,j+=4,n++){const q=white[((n/F.w|0)*7+n*13)&(T*T-1)]-.5;o[j]=c[i]*255+q;o[j+1]=c[i+1]*255+q;o[j+2]=c[i+2]*255+q;o[j+3]=alpha?alpha[n]*255:255}return o}
const STACKS=[
 {n:'Night Drive',art:'neon',s:[{id:'chrome',p:{tint:30,glints:8}},{id:'crt',p:{signal:78}}]},
 {n:'Record Sleeve',art:'ember',s:[{id:'airbrush',p:{spray:60}},{id:'halftone',p:{cell:8,knock:'No'}},{id:'worn',p:{folds:'None',age:45,rings:2}}]},
 {n:'Gig Poster',art:'rug',s:[{id:'riso',p:{inks:'Pink, blue, yellow',miss:6}},{id:'worn',p:{folds:'Quarter',age:40,fade:30,rings:0}}]},
 {n:'Late Transmission',art:'waves',s:[{id:'nebula',p:{palette:'Aurora'}},{id:'crt',p:{signal:45,bleed:20}}]},
 {n:'Old Varsity',art:'ribbon',s:[{id:'stitch',p:{density:70,sheen:70,fabric:'Felt'}},{id:'worn',p:{folds:'None',age:20,fade:60,rings:0}}]},
 {n:'Fly Poster',art:'opart',s:[{id:'wheat',p:{tear:60,wall:'Concrete'}},{id:'xerox',p:{gens:2,drag:40,toner:'Blue',paper:'Yellow'}}]}];
return{FX,STACKS,by,def,build,render}})();
export const { FX, STACKS, by, def, build, render } = Mills;
export default Mills;
