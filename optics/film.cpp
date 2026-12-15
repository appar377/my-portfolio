// Film compositor for the orthographic models in model.py.
// The approved photograph is the locked illumination pass. A depth-tested
// mesh supplies the per-fragment normal, view/light vectors and optical paths.
#include <algorithm>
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
struct Triangle {int a,b,c;};
struct Frame {V center,rot,light;};
struct Surface {float depth=-1.e5f; V n; float u=0,v=0; int id=-1;};
struct Fragment {int offset; V pos,n; float phase,polish,mask,edge; int id;};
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
    vector<Surface> depth;
    vector<Fragment> fragments;
    string name;
    explicit Film(string id):mobile(id=="tall"), name(id) {
        ifstream f("render/"+name+".mesh",ios::binary);
        int header[4];readBlock(f,header,4);
        w=header[0];h=header[1];
        if(w<300||w>2000||h<300||h>2000||header[3]!=361)throw runtime_error("camera");
        depth.resize(w*h);
        for(int part=0;part<header[2];part++){
            int counts[2];readBlock(f,counts,2);
            vector<Vertex> vertices(counts[0]);vector<Triangle> faces(counts[1]);
            readBlock(f,vertices.data(),vertices.size());readBlock(f,faces.data(),faces.size());
            for(auto [a,b,c]:faces)raster(vertices[a],vertices[b],vertices[c],part);
        }
        frames.resize(header[3]); readBlock(f,frames.data(),frames.size());
        png_image im{}; im.version=PNG_IMAGE_VERSION;
        if(!png_image_begin_read_from_file(&im,mobile?"optics/proofs/mobile.png":"optics/proofs/night.png"))throw runtime_error("plate");
        im.format=PNG_FORMAT_RGB;sw=im.width;sh=im.height;
        original.resize(sw*sh);
        if(sw<w||sh<h||!png_image_finish_read(&im,nullptr,original.data(),0,nullptr))throw runtime_error("png");
        png_image_free(&im);
        prepare();
    }
    // Barycentric interpolation in camera coordinates. Preserve the angle at
    // the seam by choosing the short way around the cylinder.
    void raster(Vertex a,Vertex b,Vertex c,int part) {
        auto d=b.p-a.p,e=c.p-a.p;
        float det=d.x*e.y-e.x*d.y;
        if(fabsf(det)<1.e-6)return;
        if(abs(a.u-b.u)>.5f)b.u+=b.u<a.u?1:-1;
        if(abs(a.u-c.u)>.5f)c.u+=c.u<a.u?1:-1;
        if(abs(a.v-b.v)>.5f)b.v+=b.v<a.v?1:-1;
        if(abs(a.v-c.v)>.5f)c.v+=c.v<a.v?1:-1;
        int left=max(0,int(min({a.p.x,b.p.x,c.p.x})));
        int top=max(0,int(min({a.p.y,b.p.y,c.p.y})));
        int right=min(w-1,int(max({a.p.x,b.p.x,c.p.x})));
        int bottom=min(h-1,int(max({a.p.y,b.p.y,c.p.y})));
        for(int y=top;y<=bottom;y++)for(int x=left;x<=right;x++){
            float rx=x+.5f-a.p.x,ry=y+.5f-a.p.y;
            float u=(rx*e.y-ry*e.x)/det,v=(d.x*ry-d.y*rx)/det,t=1-u-v;
            if(u<0||v<0||t<0)continue;
            auto& s=depth[y*w+x];
            float z=t*a.p.z+u*b.p.z+v*c.p.z;
            if(s.depth>z)continue;
            V n=(a.n*t+b.n*u+c.n*v).unit();
            if(n.z<0)n=n*(-1);
            n.y=-n.y;
            s={z,n,t*a.u+u*b.u+v*c.u,t*a.v+u*b.v+v*c.v,part};
        }
    }
    V source(int x,int y)const{return toV(original[clamp(y,0,sh-1)*sw+clamp(x,0,w-1)]);}
    V sample(float x,float y)const {
        int a=int(x),b=int(y);
        return mix(mix(source(a,b),source(a+1,b),x-a),mix(source(a,b+1),source(a+1,b+1),x-a),y-b);
    }
    float radius()const{return mobile?39.0f:54.5f;}
    void prepare(){
        plate.resize(w*h);
        V ball=frames.front().center;
        for(int y=0; y<h; y++)for(int x=0;x<w;x++){
            int i=y*w+x;
            V p=source(x,y);
            // Limit illumination to the photographic region, clear of every
            // UI label and control. Reconstruct unlit areas from neutral film.
            V dark=mobile?V{2,22,45}:V{5,21,41};
            float blank=mobile?smooth((y-466)/22.f)*max(smooth((x-258)/27.f),smooth((y-496)/25.f))
                       :smooth((y-73)/26.f)*max(smooth((x-736)/36.f),smooth((y-651)/45.f));
            if(mobile){
                if(y>934){
                    float f=smooth((y-934)/23.f);
                    float travel=(y-934)*.95f;
                    V shadow=mix(sample(x+travel,934),V{2,19,42},smooth((y-934)/82.f));
                    p=mix(p,shadow,f*smooth((x-164)/88.f));
                }
            }else{
                if(y>873 && x<125)p=mix(p,source(32,y),smooth((y-873)/36.f)*smooth((125-x)/34.f));
                if(x>=1168 && y>=890){
                    float t=smooth((x-1168)/14.f)*smooth((y-890)/13.f)*smooth((963-y)/14.f);
                    float r=sat((y-891)/71.f);
                    p=mix(p,mix(source(x,891),source(x,962),r),t);
                }
            }
            float dist=hypotf(x+.5f-ball.x,y+.5f-ball.y);
            p=mix(dark,p,blank);
            if(dist < radius()+18){
                // Interpolate the unoccluded plate on either side of the ball.
                float reach=radius()+20;
                V unlit=mix(sample(ball.x-reach,y),sample(ball.x+reach,y),sat((x-ball.x+reach)/(2*reach)));
                p=mix(unlit,p,smooth((dist-radius()-3)/15.f));
            }
            plate[i]=rgb(p);
            const auto &s=depth[i];
            if(s.id<0)continue;
            float width=s.id?1.f:(1-cosf(tau*s.v))*.5f;
            float polish=s.id?cosf(28*tau*s.v):cosf(12*tau*width);
            float mask=smooth((p.z-50)/70.f)*smooth((p.x-9)/26.f);
            if(!s.id) mask*=smooth(width*10)*smooth(10*(1-width));
            else mask*=smooth((1-s.u)*8);
            if(mask<0.001f)continue;
            float inc=1-abs(s.n.z);
            float fresnel=.045f+.955f*powf(inc,5.f);
            fragments.push_back({i,{x+.5f,y+.5f,s.depth},s.n,tau*s.u,
                                 .59f+.41f*polish,mask,fresnel,s.id});
        }
        depth.clear();
        depth.shrink_to_fit();
        cerr<<"FILM "<<name<<" lit samples "<<fragments.size()<<" of "<<w*h<<"\n";
    }
    void illuminate(int tick) {
        const Frame frame=frames[tick];
        float time=tau*tick/360;
        pixels=plate;
        #pragma omp parallel for schedule(static)
        for(int i=0;i<(int)fragments.size();++i){
            const auto &g=fragments[i];
            V base=toV(plate[g.offset]);
            V l=(frame.light-g.pos).unit();
            V halfDir=(l+V{0,0,1}).unit();
            float ndh=sat(g.n.dot(halfDir));
            float spec=lobe(25*(1-ndh));
            // The key sweeps the ribbed return before crossing the ring.
            float a=g.phase-time-.53f*sinf(time)-.12f*sinf(2*time);
            float phi=g.id==0?a-3.98f:a-1.9f;
            float key=lobe(23*(1-cosf(phi)));
            float floor=lobe(5*(1-sinf(2*phi)));
            float thin=lobe(126*(1-cosf(phi+.076f*g.polish)));
            float trail=lobe(42.f*(1.f-cosf(a-time+.4f*g.polish)));
            float pulse=.5f-.5f*cosf(time);
            float amount=.48f*key+.27f*floor+.56f*thin+.28f*spec+.36f*trail;
            // Reflect the blue orb along the actual curved surface. Fresnel
            // lifts the rim as the foreground pass approaches the camera.
            V ray=(frame.center-g.pos).unit();
            float glancing=sat(g.n.dot(ray));
            float focus=lobe(12.f*(1.f-glancing));
            float streak=lobe((g.pos.x-frame.center.x)*.011f);
            float glow=sat((frame.center.z-32.f)/268.f);
            float blue=g.mask*(.45f*focus+.32f*streak+.23f*g.edge)*(.03f+.68f*glow);
            base=glare(base,V{.022f,.35f,.99f}*blue);
            base=base*(1.f-.16f*pulse*(1.f-trail)*g.mask);
            float gleam=(.24f+g.polish*.76f)*amount+g.edge*.24f*spec;
            float weight=g.mask*(.5f+.5f*sat((base.z-68)/110.f));
            // A narrow warm softbox crosses a broader blue sky reflection.
            V fill=mix(V{.42f,.69f,1},V{1,.9f,.76f},.19f+.81f*thin);
            base=base*(1-.075f*weight*(1-key)*(1-floor));
            pixels[g.offset]=rgb(glare(base,fill*(gleam*weight)));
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
        for(int tick=0;tick<360;tick+=test?90:1){
            illuminate(tick);
            if(test){
                webp("render/"+name+"-"+to_string(tick)+".webp",w,h,(unsigned char*)pixels.data(),3,91);
            }else if(fwrite(pixels.data(),3,w*h,stdout)!=size_t(w*h))throw runtime_error("encoder");
        }
    }
};
int main(int argc,char** argv){
    if(argc<2)return 2;
    Film film(argv[1]);film.run(argc==3);
}
