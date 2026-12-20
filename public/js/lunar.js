// Âm lịch Việt Nam (thuật toán Hồ Ngọc Đức, múi giờ +7). lunar(ngày, tháng, năm) trả [ngày âm, tháng âm, năm âm, nhuận]
export const lunar=(()=>{const I=Math.floor,PI=Math.PI,TZ=7;
const jd=(d,m,y)=>{const a=I((14-m)/12),yy=y+4800-a,mm=m+12*a-3;return d+I((153*mm+2)/5)+365*yy+I(yy/4)-I(yy/100)+I(yy/400)-32045};
const nm=k=>{const T=k/1236.85,T2=T*T,T3=T2*T,dr=PI/180;let J=2415020.75933+29.53058868*k+0.0001178*T2-0.000000155*T3;J+=0.00033*Math.sin((166.56+132.87*T-0.009173*T2)*dr);
const M=359.2242+29.10535608*k-0.0000333*T2-0.00000347*T3,Mp=306.0253+385.81691806*k+0.0107306*T2+0.00001236*T3,F=21.2964+390.67050646*k-0.0016528*T2-0.00000239*T3;
let C=(0.1734-0.000393*T)*Math.sin(M*dr)+0.0021*Math.sin(2*dr*M);C=C-0.4068*Math.sin(Mp*dr)+0.0161*Math.sin(dr*2*Mp);C-=0.0004*Math.sin(dr*3*Mp);C=C+0.0104*Math.sin(dr*2*F)-0.0051*Math.sin(dr*(M+Mp));C=C-0.0074*Math.sin(dr*(M-Mp))+0.0004*Math.sin(dr*(2*F+M));C=C-0.0004*Math.sin(dr*(2*F-M))-0.0006*Math.sin(dr*(2*F+Mp));C=C+0.0010*Math.sin(dr*(2*F-Mp))+0.0005*Math.sin(dr*(2*Mp+M));
const dt=T<-11?0.001+0.000839*T+0.0002261*T2-0.00000845*T3-0.000000081*T*T3:-0.000278+0.000265*T+0.000262*T2;return I(J+C-dt+0.5+TZ/24)};
const sl=j=>{const T=(j-2451545.5-TZ/24)/36525,T2=T*T,dr=PI/180,M=357.52910+35999.05030*T-0.0001559*T2-0.00000048*T*T2,L0=280.46645+36000.76983*T+0.0003032*T2;let DL=(1.914600-0.004817*T-0.000014*T2)*Math.sin(dr*M);DL+=(0.019993-0.000101*T)*Math.sin(dr*2*M)+0.000290*Math.sin(dr*3*M);let Lr=(L0+DL)*dr;Lr-=PI*2*I(Lr/(PI*2));return I(Lr/PI*6)};
const m11=y=>{const off=jd(31,12,y)-2415021,k=I(off/29.530588853);let n=nm(k);if(sl(n)>=9)n=nm(k-1);return n};
const leapOff=a11=>{const k=I((a11-2415021.076998695)/29.530588853+0.5);let last=0,i=1,arc=sl(nm(k+i));do{last=arc;i++;arc=sl(nm(k+i))}while(arc!=last&&i<14);return i-1};
return (d,m,y)=>{const dn=jd(d,m,y),k=I((dn-2415021.076998695)/29.530588853);let ms=nm(k+1);if(ms>dn)ms=nm(k);let a11=m11(y),b11=a11,ly;if(a11>=ms){ly=y;a11=m11(y-1)}else{ly=y+1;b11=m11(y+1)}
const day=dn-ms+1,diff=I((ms-a11)/29);let mon=diff+11,leap=0;if(b11-a11>365){const lo=leapOff(a11);if(diff>=lo){mon=diff+10;if(diff==lo)leap=1}}if(mon>12)mon-=12;if(mon>=11&&diff<4)ly-=1;return [day,mon,ly,leap]}})();
