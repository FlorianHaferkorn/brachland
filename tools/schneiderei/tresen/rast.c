#include <math.h>
static double mi(double a,double b,double c){return fmin(a,fmin(b,c));} static double ma_(double a,double b,double c){return fmax(a,fmax(b,c));}
void rast(const long*I,long nt,const double*U,const double*E,long ne,long B,long H,double*aus,unsigned char*ma){
 for(long t=0;t<nt;t++){long i=I[3*t],j=I[3*t+1],l=I[3*t+2];double ax=U[2*i],ay=U[2*i+1],bx=U[2*j],by=U[2*j+1],cx=U[2*l],cy=U[2*l+1],dd=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);if(fabs(dd)<1e-6)continue;double e=-.6/fmax(sqrt(fabs(dd)),1.);
 long y0=fmax(floor(mi(ay,by,cy)-1),0),y1=fmin(ma_(ay,by,cy)+2,H),x0=fmax(floor(mi(ax,bx,cx)-1),0),x1=fmin(ma_(ax,bx,cx)+2,B);
 for(long y=y0;y<y1;y++)for(long x=x0;x<x1;x++){double w1=((x-ax)*(cy-ay)-(cx-ax)*(y-ay))/dd,w2=((bx-ax)*(y-ay)-(x-ax)*(by-ay))/dd,w0=1-w1-w2;if(w0>=e&&w1>=e&&w2>=e){for(long q=0;q<ne;q++)aus[(y*B+x)*ne+q]=w0*E[i*ne+q]+w1*E[j*ne+q]+w2*E[l*ne+q];ma[y*B+x]=1;}}}}
void tiefe(const long*I,long nt,const double*P,long n,double*zb){
 for(long t=0;t<nt;t++){const double*a=P+3*I[3*t],*b=P+3*I[3*t+1],*c=P+3*I[3*t+2];double dd=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);if(fabs(dd)<1e-9)continue;
 long y0=fmax(floor(mi(a[1],b[1],c[1])),0),y1=fmin(ma_(a[1],b[1],c[1])+2,n),x0=fmax(floor(mi(a[0],b[0],c[0])),0),x1=fmin(ma_(a[0],b[0],c[0])+2,n);
 for(long y=y0;y<y1;y++)for(long x=x0;x<x1;x++){double w1=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/dd,w2=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/dd,w0=1-w1-w2;if(w0>=-.01&&w1>=-.01&&w2>=-.01){double z=w0*a[2]+w1*b[2]+w2*c[2];if(z<zb[y*n+x])zb[y*n+x]=z;}}}}
