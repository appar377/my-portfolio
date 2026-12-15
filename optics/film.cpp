// Rasterise the evaluated, animated voile from Blender. The reference is
// used for the sapphire only. Light, the empty studio and the silk are 3D passes.
#include <algorithm>
#include <cstdint>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>
#include <png.h>
#include <webp/encode.h>
using namespace std;

constexpr float tau = 6.283185307179586f;
float sat(float a){ return clamp(a,0.f,1.f); }
float smooth(float x){ x=sat(x);return x*x*(3-2*x); }
float lobe(float x){ return 1.f/(1.f+x*x); }
struct V {
    float x=0,y=0,z=0;
    V operator+(V a) const {return {x+a.x,y+a.y,z+a.z};}
    V operator-(V a) const {return {x-a.x,y-a.y,z-a.z};}
    V operator*(float a) const {return {a*x,a*y,a*z};}
    float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
    V unit()const{return *this*(1.f/sqrtf(dot(*this)+1.e-10f));}
};
using RGB = array<unsigned char,3>;
RGB rgb(V c){return { (unsigned char)clamp(c.x+.5f,0.f,255.f),(unsigned char)clamp(c.y+.5f,0.f,255.f),(unsigned char)clamp(c.z+.5f,0.f,255.f)};}
V toV(RGB p){return {float(p[0]),float(p[1]),float(p[2])};}
V mix(V a,V b,float t){return a+(b-a)*t;}
V glare(V original,V extra){
    return {original.x+(255-original.x)*sat(extra.x),original.y+(255-original.y)*sat(extra.y),original.z+(255-original.z)*sat(extra.z)};
}
struct Vertex {V p,n; float u,v;};
struct Pose {V p,n;};
struct Patch {float depth=-1e5f; V n; float s=0,t=0,ds=0,dt=0;};
struct Triangle {int a,b,c;};
struct Frame {V center,rot,light;};
template<typename T> void readBlock(ifstream& f, T* data, size_t n) {
    if(!f.read((char*)data,n*sizeof(T)))throw runtime_error("mesh read failed");
}
void webp(string name,int w,int h,const unsigned char* data,int channels,float quality=93) {
    unsigned char* encoded=nullptr;
    size_t n=channels==4?WebPEncodeRGBA(data,w,h,w*4,quality,&encoded):WebPEncodeRGB(data,w,h,w*3,quality,&encoded);
    if(!n || !ofstream(name,ios::binary).write((char*)encoded,n))throw runtime_error("webp write failed");
    WebPFree(encoded);
}

struct Film {
    int w=0,h=0,sw=0,sh=0;
    bool mobile;
    vector<RGB> original,plate,pixels;
    vector<Frame> frames;
    vector<Vertex> band;
    vector<Triangle> tessellation;
    vector<vector<Pose>> wave;
    vector<Patch> near,far;
    vector<V> surface,scratch,soft;
    vector<V> path;
    float narrow=1e5f;
    string name;
    explicit Film(string id):mobile(id=="tall"),name(id) {
        ifstream f("render/"+name+".mesh",ios::binary);
        int header[4];readBlock(f,header,4);
        w=header[0];h=header[1];
        if(w<300||w>2000||h<300||h>2000||header[2]!=1||header[3]!=361)throw runtime_error("camera");
        int counts[2];readBlock(f,counts,2);
        band.resize(counts[0]);tessellation.resize(counts[1]);
        readBlock(f,band.data(),band.size());readBlock(f,tessellation.data(),tessellation.size());
        frames.resize(header[3]);readBlock(f,frames.data(),frames.size());
        png_image im{}; im.version=PNG_IMAGE_VERSION;
        if(!png_image_begin_read_from_file(&im,mobile?"optics/proofs/mobile.png":"optics/proofs/night.png"))throw runtime_error("plate");
        im.format=PNG_FORMAT_RGB;sw=im.width;sh=im.height;
        original.resize(sw*sh);
        if(sw<w||sh<h||!png_image_finish_read(&im,nullptr,original.data(),0,nullptr))throw runtime_error("png");
        png_image_free(&im);

        ifstream in("render/"+name+".wave",ios::binary);
        int sz[2];readBlock(in,sz,2);
        if(sz[0]!=36 || sz[1]!=int(band.size()))throw runtime_error("wave size");
        wave.resize(sz[0],vector<Pose>(sz[1]));
        for(auto& v:wave)readBlock(in,v.data(),v.size());
        for(int k=0;k<3;++k){
            float dx=0,dy=0,dz=0,rms=0,n=0;
            for(auto& shot:wave)for(int i=0;i<sz[1];++i){
                const float u=band[i].u*19;
                if((u<6?0:u<14?1:2)!=k)continue;
                V diff=shot[i].p-band[i].p;
                dx=max(dx,abs(diff.x));dy=max(dy,abs(diff.y));dz=max(dz,abs(diff.z));
                rms+=diff.dot(diff);++n;
            }
            cerr<<"SILK_RANGE "<<name<<" "<<k<<" xyz "<<dx<<" "<<dy<<" "<<dz<<" rms "<<sqrtf(rms/n)<<"\n";
            if(min({dx,dy,dz})<20||rms/n<900)throw runtime_error("inactive fabric");
        }
        int total=w*h;
        plate.resize(total);pixels.resize(total);
        near.resize(total);far.resize(total);
        surface.resize(total);scratch.resize(total);soft.resize(total);
        for(int y=0;y<h;y++)for(int x=0;x<w;x++){
            float a=x/float(w),b=y/float(h);
            float q=hypotf((a-.72f)*1.3f,(b-(mobile?.705f:.44f))*(mobile?2.5f:1.1f));
            float glow=lobe(q*3.f);
            float floor=smooth((b-(mobile?.80f:.60f))/(mobile?.2f:.4f));
            float grain=cosf(73*x+351.23f*y)*.55f;
            V c=(mobile?V{2,21,44}:V{4,19,38})+V{4,14,28}*glow+V{1,10,22}*(floor*(.27f+.73f*a));
            plate[y*w+x]=rgb(c+V{1,1,1}*grain);
        }
    }
    V source(int x,int y)const{return toV(original[clamp(y,0,sh-1)*sw+clamp(x,0,w-1)]);}
    V sample(float x,float y)const {
        int a=int(x),b=int(y);
        return mix(mix(source(a,b),source(a+1,b),x-a),mix(source(a,b+1),source(a+1,b+1),x-a),y-b);
    }
    float radius()const{return mobile?39.0f:54.5f;}

    static V cubic(V a,V b,V c,V d,float t){
        V p=(c-a)*.5f, q=(d-b)*.5f;
        return b + (p+((c-b)*3.f-p*2.f-q+((b-c)*2.f+p+q)*t)*t)*t;
    }
    // Aim the same camera at the moving opening from any playhead position.
    // Use opposed centreline samples so that a single edge fold cannot shift it.
    void lens(){
        vector<V> track;
        for(auto& key:wave){
            auto at=[&](float u){return key[size_t(roundf(u*30))*65+32].p;};
            V center{};
            for(int i=0;i<100;i++)center=center+at(6.f+i*.08f+.04f)*.01f;
            V sides=(at(8)+at(12))*.5f;
            V poles=(at(10)+(at(6)+at(14))*.5f)*.5f;
            V aim={center.x*.62f+sides.x*.38f,center.y*.62f+poles.y*.38f-(mobile?19.f:19.f),0};
            // Find the clearest view near the centre of the eye as the train
            // rises in front of it. Penalise large excursions off the axis.
            vector<V> local;
            const float reach=mobile?180:320;
            for(size_t k=0;k<key.size();k+=3){
                const V a=key[k].p-aim;
                if(a.x*a.x+a.y*a.y<reach*reach)local.push_back(a);
            }
            float best=-1e9f;
            V target=aim;
            for(int y=-13;y<=9;y++)for(int x=-10;x<=10;x++){
                float dx=x*(mobile?4.f:7.f),dy=y*(mobile?4.f:7.f);
                float gap=reach*reach;
                for(auto a:local)gap=min(gap,(a.x-dx)*(a.x-dx)+(a.y-dy)*(a.y-dy));
                float score=sqrtf(gap)-.35f*hypotf(dx,dy);
                if(score>best){best=score;target={aim.x+dx,aim.y+dy,0};}
            }
            track.push_back(target);
        }
        ofstream lens("output/"+name+"-lens.json");
        lens<<"[";
        float clearance=1000.f,dx=0,dy=0;
        for(int j=0;j<=36;j++){
            int i=j%36;
            auto p=track[i]*.54f+(track[(i+35)%36]+track[(i+1)%36])*.23f;
            path.push_back(p);
            for(auto& vertex:wave[i]){
                auto delta=vertex.p-p;
                clearance=min(clearance,hypotf(delta.x,delta.y));
            }
            dx=max(dx,abs(p.x-track[0].x));dy=max(dy,abs(p.y-track[0].y));
            if(j)lens<<",";
            lens<<"["<<roundf(10000*p.x/w)/10000<<","<<roundf(10000*p.y/h)/10000<<"]";
        }
        lens<<"]\n";
        cerr<<"SILK_LENS "<<name<<" shift "<<dx<<" "<<dy<<" minimum free radius "<<clearance<<"\n";
        if(clearance<(mobile?30.f:62.f))throw runtime_error("blocked lens");
    }
    void renderBand(int tick){
        int key=(tick/10)%36;
        float weight=(tick%10)/10.f;
        auto& a=wave[(key+35)%36]; auto& b=wave[key];
        auto& c=wave[(key+1)%36]; auto& d=wave[(key+2)%36];
        vector<Pose> vertices(b.size());
        for(size_t i=0;i<b.size();++i){
            vertices[i]={cubic(a[i].p,b[i].p,c[i].p,d[i].p,weight),
                         cubic(a[i].n,b[i].n,c[i].n,d[i].n,weight).unit()};
        }

        auto aim=cubic(path[(key+35)%36],path[key],path[key+1],path[(key+2)%36],weight);
        float clear2=w*w;
        for(auto& vertex:vertices){
            auto delta=vertex.p-aim;
            clear2=min(clear2,delta.x*delta.x+delta.y*delta.y);
        }
        narrow=min(narrow,sqrtf(clear2));
        fill(near.begin(),near.end(),Patch{});
        fill(far.begin(),far.end(),Patch{});
        for(auto [ia,ib,ic]:tessellation){
            const auto& a=vertices[ia];const auto& b=vertices[ib];const auto& c=vertices[ic];
            V u=b.p-a.p,v=c.p-a.p;
            float det=u.x*v.y-u.y*v.x;
            if(fabsf(det)<1e-6f)continue;
            int left=max(0,int(min({a.p.x,b.p.x,c.p.x})));
            int right=min(w-1,int(max({a.p.x,b.p.x,c.p.x})));
            int top=max(0,int(min({a.p.y,b.p.y,c.p.y})));
            int bottom=min(h-1,int(max({a.p.y,b.p.y,c.p.y})));
            // Screen-space footprint of both weave directions.
            float du=band[ib].v-band[ia].v, dv=band[ic].v-band[ia].v;
            float dt=hypotf(v.y*du-u.y*dv,u.x*dv-v.x*du)/fabsf(det);
            du=band[ib].u-band[ia].u; dv=band[ic].u-band[ia].u;
            float ds=19*hypotf(v.y*du-u.y*dv,u.x*dv-v.x*du)/fabsf(det);
            for(int y=top;y<=bottom;y++)for(int x=left;x<=right;x++){
                float px=x+.5f-a.p.x,py=y+.5f-a.p.y;
                float f=(px*v.y-py*v.x)/det,g=(u.x*py-u.y*px)/det,e=1-f-g;
                if(e<-.00001f||f<-.00001f||g<-.00001f)continue;
                float z=e*a.p.z+f*b.p.z+g*c.p.z;
                int index=y*w+x;
                auto& back=far[index];auto& front=near[index];
                if(z<back.depth)continue;
                V n=(a.n*e+b.n*f+c.n*g).unit();
                if(n.z<0)n=n*(-1);
                n.y*=-1;
                float s=(e*band[ia].u+f*band[ib].u+g*band[ic].u)*19;
                float t=e*band[ia].v+f*band[ib].v+g*band[ic].v;
                Patch next={z,n,s,t,ds,dt};
                if(z>=front.depth){
                    if(z-front.depth>2) back=front;
                    front=next;
                }else if(front.depth-z>2)back=next;
            }
        }
    }
    static float wrap(float a, float width){
        return lobe((1-cosf(a))/width);
    }
    V lightSilk(V base, const Patch& g,int x,int y,float phase,const Frame& orb)const {
        if(g.depth<-9900)return base;
        const float s=g.s, t=g.t;
        V pos={x+.5f,y+.5f,g.depth};
        V light=(orb.light-pos).unit();
        V halfDir=(light+V{0,0,1}).unit();
        V n=g.n;
        float face=sat(n.z);
        float fresnel=powf(1-face,3);
        float edge=min(t,1-t)/max(.0001f,g.dt);
        float hem=lobe((edge-.7f)/.9f);
        V refl=n*(2*face)-V{0,0,1};
        float furnace=lobe(21*(1-abs(n.dot(halfDir))));
        float sky=lobe(4.5f*(refl.y-.33f*sinf(phase*2+.5f*s)));
        float windows=lobe(12.f*(refl.x+.32f*cosf(phase+s*.72f)));
        float key=s*.915f-2*phase-.31f*sinf(phase)+.41f*sinf(4*t+.7f*s)+2.27f;
        float drift=wrap(key+.49f,.28f);
        float wave=wrap(key+.17f,.034f);
        float bounce=wrap(1.12f*s-1.65f-2*phase-.38f*sinf(phase+.4f*s)+.34f*cosf(4*t+.4f*s),.027f);
        float window=wrap(.71f*s-1.73f-2*phase+.16f*sinf(t*4.7f-2*phase),.021f);
        float flash=wrap(2.27f*s-3*phase+.5f*cosf(phase)+1.45f*t,.064f);
        float crossing=lobe((s-14.5f)/1.45f)+lobe((s-5.4f)/1.45f);
        float glimpse=wrap(5*t+.72f*s-2*phase,.18f);
        float pool=.24f+.52f*drift+.27f*windows+.49f*furnace+.26f*bounce+.17f*flash;
        // Integrate long parallel filaments, fading high frequencies at
        // glancing angles instead of introducing a moiré in the weave.
        const float thread=tau*13.4f*t+.14f*sinf(1.25f*s-2*phase+t*4);
        const float width=tau*13.4f*g.dt;
        float strong=wrap(thread+.7f*sinf(15.6f*t)-.33f*cosf(8.3f*t),.035f+.08f*width)*smooth((3.4f-width)/2.2f);
        float fine=wrap(thread*2.75f+.74f*sinf(37*t)+.16f*cosf(s-2*phase),.12f+.14f*width)*smooth((3.32f-2.75f*width)/2.1f);
        float fine2=wrap(thread*4.83f+.33f*cosf(18*t),.15f+.25f*width)*smooth((3.4f-4.83f*width)/2.1f);
        float fold=.5f+.5f*cosf(thread*.293f+.53f*s-1.1f*sinf(phase));
        float pleat=wrap(t*15.7f+1.22f*s-2*phase+.62f*sinf(t*9+s),.18f);
        float warp=wrap(t*9.8f+.82f*s-2*phase+.12f*sinf(16*t+2*s+phase),.51f);
        float luster=.08f+.14f*strong+.28f*fine+.16f*fine2+.29f*fold+.30f*pleat;
        float gauze=.29f+.25f*fold+.13f*strong+.29f*fresnel+.45f*warp;
        float pearl=(.07f+.42f*sky+.22f*windows+.72f*fresnel+.59f*furnace)*(.49f+.85f*luster);
        float blade=lobe(31.f*(refl.x*.43f+refl.y*.83f-.42f*sinf(s*.48f-2*phase)));
        float sheaf=wrap(17*t+1.57f*s-2*phase+.84f*cosf(t*6-2*s+phase),.062f);
        float spark=pool*(.15f*strong+.39f*fine+.27f*fine2+.35f*wave+.28f*glimpse+.36f*flash+.25f*pleat)
                    +.25f*hem+.24f*blade+.23f*sheaf+.31f*window;
        float warmth=sat(1.18f*wave+.83f*furnace+.62f*glimpse+.94f*bounce);
        V cold={.32f,.63f,1};
        V pearlLight=mix(cold,V{1.f,.78f,.48f},warmth);
        V ice=mix(V{.22f,.42f,.83f},V{.67f,.85f,1.f},sky);
        float sapphire=lobe((pos.x-orb.center.x)/(110.f*(mobile?.61f:1.f)))*
                       lobe((pos.y-orb.center.y)/(230.f*(mobile?.61f:1.f)));
        float veil=smooth((t+.001f)/.095f)*smooth((1.001f-t)/.098f);
        float falloff=(.15f+.85f*veil);
        float line=wrap(t*39.82f+.31f*sinf(s*1.32f+2*phase)+.66f*cosf(t*13),.036f+.031f*width)*smooth((6.4f-width)/3.4f);
        float shot=wrap(.72f*s-2*phase+.67f*sinf(s-2*phase)+t*3.16f+.26f,.188f);
        float crimp=wrap(.92f*s-2*phase-.49f*cosf(s-2*phase)+t*3.16f+1.72f,.31f);
        float flute=wrap(.26f*thread+.71f*s-2*phase+.6f*sinf(4*t+.91f*s),.12f);
        float back=sat((-g.depth-45)/(mobile?165.f:300.f));
        float transmission=sat((.21f+.46f*gauze+.32f*pearl+.16f*strong+.1f*hem+.09f*wave+.07f*bounce+.13f*flute+.035f*shot+.21f*line)*falloff);
        V radiance=V{.017f,.057f,.162f}+V{.052f,.174f,.71f}*(sapphire*.53f);
        radiance=radiance+ice*(pearl*.66f+.17f*luster)+pearlLight*(spark*1.12f);
        radiance=radiance+V{.29f,.51f,1}*(.18f*(1.f-wave)*fold)+V{1.f,.91f,.75f}*(.94f*pool*(wave+.61f*bounce)*(.61f+.65f*fold+.23f*flute));
        radiance=radiance*(.93f-.20f*back-.14f*crossing)+V{.46f,.69f,1.f}*(.28f*flute+.10f*warp);
        radiance=radiance+V{.51f,.74f,1.f}*(hem*.25f)+V{.35f,.78f,1.0f}*(.42f*line*(.48f+.85f*crimp)+.18f*shot*(fold+.13f));
        radiance=radiance+V{.76f,.68f,1.f}*(.21f*crimp*(.54f*fine+pleat+warp));
        auto expose=[](float c){
            return 255.f*(1-expf(-1.36f*max(0.f,c)));};
        V cl={expose(radiance.x),expose(radiance.y),expose(radiance.z)};
        return mix(base,cl,transmission);
    }
    void diffuse(const vector<V>& src,vector<V>& dst,int r,int d){
        int count=d==1?h:w, dim=d==1?w:h;
        #pragma omp parallel for schedule(static)
        for(int i=0;i<count;i++){
            const int o=d==1?i*w:i;
            auto get=[&](int j){return src[o+clamp(j,0,dim-1)*d];};
            V sum{};
            for(int j=-r;j<=r;j++)sum=sum+get(j);
            for(int j=0;j<dim;j++){
                dst[o+j*d]=sum*(1.f/(2*r+1));
                sum=sum+get(j+r+1)-get(j-r);
            }
        }
    }
    void illuminate(int tick){
        const float phase=tau*(tick%360)/360;
        const Frame frame=frames[tick%360];
        renderBand(tick);
        #pragma omp parallel for schedule(static)
        for(int y=0;y<h;y++)for(int x=0;x<w;x++){
            int i=y*w+x;
            V base=toV(plate[i]);
            V a=lightSilk(base,far[i],x,y,phase,frame);
            surface[i]=lightSilk(a,near[i],x,y,phase,frame);
        }
        // Diffuse energy from the bright crests and the shallow foreground.
        int r=mobile?4:8;
        diffuse(surface,scratch,r,1);
        diffuse(scratch,soft,r,w);
        diffuse(soft,scratch,r,1);
        diffuse(scratch,soft,r,w);
        #pragma omp parallel for schedule(static)
        for(int y=0;y<h;y++)for(int x=0;x<w;x++){
            int i=y*w+x;
            auto& hit=near[i];
            float dof=hit.depth<-9999?.26f:smooth((hit.s-14.7f)/2.4f)*(.56f+.42f*smooth((hit.depth-(mobile?158:260))/(mobile?94.f:174.f)));
            float fade=hit.depth<-9999?0:smooth((-hit.depth-122)/168.f);
            float blend=.048f+.77f*dof+.11f*fade;
            V hard=surface[i];
            if(x>0&&x+1<w&&y>0&&y+1<h){
                bool silhouette=false;
                V span{};
                for(int d:{-1,1,-w,w}){
                    span=span+surface[i+d];
                    silhouette=silhouette||abs(near[i+d].depth-hit.depth)>56.f;
                }
                if(silhouette){
                    hard=hard*.46f+span*.135f;
                    blend=max(blend,.23f);
                }
            }
            V a=mix(hard,soft[i],sat(blend));
            // A soft shoulder keeps the silver weave visible at crossings.
            V glow=soft[i]*(.135f*sat((soft[i].z-70)/130.f));
            a=a+glow;
            auto shoulder=[](float v){
                return v<211.f ? v : 211.f + 46.f*(1-expf(-(v-211.f)/46.f));};
            a={shoulder(a.x),shoulder(a.y),shoulder(a.z)};
            const float k=y/float(h);
            if(k>.78f && hit.depth<-9999){
                int ry=clamp(int(h*(1.68f-k*.96f)+6*sinf(phase+x*.003f)),0,h-1);
                a=a+soft[ry*w+x]*(.21f*smooth((k-.78f)/.19f));
            }
            pixels[i]=rgb(a);
        }
    }
    // Ray-sphere intersection for the independent foreground pass. Bake
    // a loop atlas so the ball can cross the portal during a scroll.
    void sphere(){
        constexpr int size=128,cols=10,rows=12;
        vector<unsigned char> rgba(size*cols*size*rows*4);
        const V center=frames[0].center;
        for(int index=0;index<rows*cols;index++){
            const Frame& pose=frames[index*3];
            V light=(pose.light-pose.center).unit();
            for(int y=0;y<size;y++)for(int x=0;x<size;x++){
                float u=(x+.5f-size*.5f)/60.f,v=(y+.5f-size*.5f)/60.f;
                float r=u*u+v*v;
                float alpha=smooth((1.014f-r)*32);
                if(!alpha)continue;
                V n={u,v,sqrtf(max(0.f,1-r))};
                V normal=n.unit();
                // Project the measured sapphire albedo onto the rotating shell.
                V spin={u*cosf(pose.rot.z)-v*sinf(pose.rot.z),v*cosf(pose.rot.z)+u*sinf(pose.rot.z),n.z};
                float dx=spin.x+pose.rot.y*spin.z*.63f;
                float dy=spin.y-pose.rot.x*spin.z*.63f;
                float scale=min(1.f,.998f/sqrtf(dx*dx+dy*dy+.000001f));
                V base=sample(center.x-.5f+dx*radius()*scale,center.y-.5f+dy*radius()*scale);
                V refl=normal*(2*normal.z)-V{0,0,1};
                float key=lobe((1-refl.dot(light))*135);
                float power=lobe((1-refl.dot(light))*10);
                float edge=powf(1-n.z,4.f);
                float caustic=lobe((1-refl.dot(V{-light.x,-light.y,light.z}))*16);
                V lit=glare(base, V{.91f,.98f,1}*(.88f*key+.12f*power)
                                         + V{.05f,.41f,1}*(.3f*caustic+.34f*edge));
                RGB col=rgb(lit);
                int ofs=4*((size*(index/cols)+y)*size*cols+(index%cols)*size+x);
                for(int k=0;k<3;k++)rgba[ofs+k]=col[k];
                rgba[ofs+3]=(int)(255*alpha);
            }
        }
        webp("output/sapphire.webp",size*cols,size*rows,rgba.data(),4,88);
        ofstream path("output/orbit.json");
        path<<"[";
        for(int i=0;i<=360;i+=6){
            auto p=frames[i].center-center;
            if(i)path<<",";
            path<<"["<<roundf(p.x/radius()*10000)/10000<<","<<roundf(p.y/radius()*10000)/10000<<","<<roundf(p.z*100)/100<<"]";
        }
        path<<"]\n";
        V d=frames[0].center-frames.back().center;
        if(d.dot(d)>.001f)throw runtime_error("sphere loop");
    }
    void run(bool test){
        lens();
        if(!mobile)sphere();
        illuminate(0);
        webp("output/"+name+".webp",w,h,(unsigned char*)pixels.data(),3,94);
        auto first=pixels;
        illuminate(360);
        size_t error=0;
        for(size_t i=0;i<first.size();i++)for(int k=0;k<3;k++)
            error+=abs(int(first[i][k])-int(pixels[i][k]));
        cerr<<"LOOP "<<name<<" endpoint mean absolute RGB error "<<double(error)/(3*w*h)<<"\n";
        if(error>size_t(w*h/50))throw runtime_error("film loop");
        for(int tick=0;tick<360;tick+=test?30:1){
            illuminate(tick);
            if(test || tick==48 || tick==143 || tick==221 || tick==312){
                webp("render/"+name+"-"+to_string(tick)+".webp",w,h,(unsigned char*)pixels.data(),3,91);
            }
            if(!test && fwrite(pixels.data(),3,w*h,stdout)!=size_t(w*h))throw runtime_error("encoder");
        }
        cerr<<"SILK_SIGHT "<<name<<" minimum free radius "<<narrow<<"\n";
        if(narrow<(mobile?29.f:58.f))throw runtime_error("interpolated lens");
    }
};
int main(int argc,char** argv){
    if(argc<2)return 2;
    Film film(argv[1]);film.run(argc==3);
}
