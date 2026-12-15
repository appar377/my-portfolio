"""A continuous shot-silk ribbon. One edge arrives at the lower left, crosses under the eye and returns above the far side.
Orthographic camera units are 100px. Keep the two art directions independent.
Run with blender -b --factory-startup --python optics/model.py.
"""
from math import sin, cos, tau, sqrt, exp
from pathlib import Path
import bpy
import struct

out = Path("render")
out.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 1, 360
scene.render.engine = 'CYCLES'
scene.world = bpy.data.worlds.new("Navy infinity")
scene.world.color = (0.004, 0.012, 0.032)
scene.unit_settings.system = 'METRIC'


def glass(name, color, index):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = 0.03
    bsdf.inputs["Roughness"].default_value = 0.065
    bsdf.inputs["IOR"].default_value = index
    transmission = bsdf.inputs.get("Transmission Weight") or bsdf.inputs.get("Transmission")
    transmission.default_value = 0.98
    return material


crystal = glass("Silver voile", (0.57, 0.81, 1.0), 1.47)
blue = glass("Blue glass", (0.012, 0.052, 0.81), 1.61)


def film(name, width, height, outer, center, mobile=False):
    def world(x, y, z):
        return ((x - width/2)/100, (height/2 - y)/100, z/100)
    def pixel(v):
        return (width/2+100*v.x, height/2-100*v.y, 100*v.z)

    # Irregular path in optical camera coordinates. Columns give the centre,
    # half width, roll, local lift amplitude, side sway, and torsional freedom.
    # The two crossings sit on opposite sides of the focal plane.
    wide_path = [
        (-120,1280, 238,155,-0.46, 188,144,0.96),
        (86,1120, 168,132,0.17,176,123,1.07),
        (238,930, 64,116,0.69,176,130,1.32),
        (452,822,-59,114,0.17, 117,121,1.24),
        (715,769,-185,108,-0.79,127,54,1.20),
        (946,766,-262,92,-0.41,114,60,0.89),
        (1154,720,-232,89,0.53,85,65,0.69),
        (1304,606,-203,84,0.76,117,84,0.56),
        (1358,398,-174,91,0.22,87,82,0.65),
        (1306,220,-111,92,-0.57,68,99,0.82),
        (1158,150, -16,90,-0.84,69,96,0.87),
        (984,211, 83,94,-0.26,90,62,0.7),
        (870,402,170,102,0.49,106,64,0.72),
        (870,590,206,96,0.63,84,64,0.85),
        (1019,745,244,100,0.78,107,74,1.02),
        (1238,807,313,127,-0.18,146,110,1.13),
        (1448,731,412,176,-0.66,194,134,1.26),
        (1626,531,487,212,0.12,205,170,1.30),
        (1860,273,522,227,0.52,245,184,1.25),
        (2214,188,562,260,0.79,252,205,1.41),
    ]
    tall_path = [
        (-624,1190,158,104,-0.46,158,100,1.13),
        (-402,1114,97,96,0.17,144,110,1.32),
        (-234,973,52,79,0.69,118,99,1.22),
        (-69,891,-30,90,0.17,121,89,1.29),
        (95,872,-101,79,-0.79,149,78,1.28),
        (225,876,-179,62,-0.41,85,51,0.9),
        (350,851,-161,56,0.53,73,44,0.85),
        (449,785,-127,56,0.76,68,62,0.72),
        (501,668,-88,62,0.22,63,57,0.64),
        (476,557,-47,58,-0.57,42,74,0.79),
        (385,528, 0,59,-0.84,39,66,0.98),
        (271,556,48,64,-0.26,48,42,0.84),
        (190,665,116,65,0.49,60,47,0.77),
        (174,774,146,59,0.63,60,40,0.91),
        (249,878,162,71,0.78,76,66,1.1),
        (385,912,193,93,-0.18,116,77,1.14),
        (515,846,247,127,-0.66,142,98,1.25),
        (640,703,299,147,0.12,154,107,1.33),
        (815,595,322,162,0.52,175,139,1.31),
        (1069,524,365,169,0.79,199,146,1.34),
    ]
    path = tall_path if mobile else wide_path
    N, M, keys = (len(path)-1)*30, 65, 36

    def guide(u):
        k = min(len(path)-2, int(u))
        p = u-k
        a,b,c,d = [path[max(0,min(len(path)-1,k+j))] for j in (-1,0,1,2)]
        return tuple(bi + .5*p*((ci-ai)+p*((2*ai-5*bi+4*ci-di)+p*(3*(bi-ci)+di-ai)))
                     for ai,bi,ci,di in zip(a,b,c,d))

    def spine(u, phase):
        x,y,z,r,roll,lift,sway,twist = guide(u)
        # A gust runs down the length from the incoming train, around the
        # loop and into the foreground. The free selvages lag the centre.
        p = phase+.157*sin(phase-.42)+.042*sin(phase*3+.8)+.59
        a = u*.795-p*2.0
        b = u*1.36-p*3.0
        wind = .67*sin(a-1.9)+.25*sin(b+.82)+.11*sin(2.34*u-p*4.0)
        bank = .59*sin(.629*u-2*p+.49)+.26*sin(1.23*u-3*p+2.12)+.19*sin(p+.3)
        # Shape the first frame without forcing the whole material to
        # stop together at the loop join.
        arch = exp(-.038*(u-10.25)**2)
        turn = sin(phase*2+.43*sin(phase))
        # Start on an open oval and let the wind push the opening off axis.
        rest = exp(-4.9*(1-cos(phase)))
        burst = 1-arch*(.285+.56*rest)
        x += sway*bank*burst - (34 if mobile else 84)*arch*turn
        y += lift*wind*burst + (21 if mobile else 41)*arch*sin(2*p+.58)*(1-.86*rest)
        x += (18 if mobile else 35)*rest*arch*cos((u-8)*.785)
        y -= (13 if mobile else 38)*rest*arch*sin((u-6)*.78+.5)
        z += lift*(.74*cos(a-.55)+.27*cos(b-.1)) + (48 if mobile else 94)*arch*cos(p*2+u*.41)
        # Leave breathing room for the words and the navigation. The outer
        # silhouette is still free to fly past the sides and the lower edge.
        if mobile:
            if y<541: y=541+(y-541)/(1+(541-y)*.043)
        else:
            if y<147: y=147+(y-147)/(1+(147-y)*.026)
            protect = exp(-.44*(u-3.4)**2)
            y += protect*max(0,760-y)*.91
        roll += (1-.43*arch*rest)*twist*(.83*sin(a+.16)+.34*sin(b+.76)+.13*sin(1.69*u-4*p+.23))
        roll = 1.4*roll/sqrt(1.65+.59*roll*roll)
        r *= 1+.156*sin(b+.34)+.135*cos(.5*u-p)-.071*arch+.18*(1-arch)
        return x,y,z,r,roll,twist,a,b,p

    def weave(phase):
        guide_points = [spine(i/30,phase) for i in range(N+1)]
        # Filter the centreline and tangent together to avoid a kink when
        # the breeze pushes one part toward its clearance limit.
        def smooth_points(vals, window):
            result=[]
            for i in range(len(vals)):
                parts = vals[max(0,i-window):min(len(vals),i+window+1)]
                result.append(tuple(sum(col)/len(col) for col in zip(*parts)))
            return result
        centers = smooth_points(smooth_points(smooth_points(guide_points,16),15),13)
        for i,(x,y,z,r,roll,tw,a,b,p) in enumerate(centers):
            u=i/30
            prev, following = centers[max(0,i-1)],centers[min(i+1,N)]
            dx,dy,dz = (following[j]-prev[j] for j in range(3))
            flat=sqrt(dx*dx+dy*dy)
            mag=sqrt(flat*flat+dz*dz)
            # Local transverse and binormal axes are orthonormal to the
            # path in three-space. Integrate the folds at fixed yarn spacing.
            ax,ay=-dy/flat,dx/flat
            bx,by,bz=-dx*dz/(mag*flat),-dy*dz/(mag*flat),flat/mag
            offsets = [(0,0)]
            for j in range(1,M):
                v=2*(j-.5)/(M-1)-1
                edge = abs(v)**2
                pitch = roll + .63*v*sin(a-.4) + .39*sin(b-4.2*v)
                pitch += .245*sin(.93*u-2*p+8.9*v)+.124*sin(17.4*v+1.3*u-3*p)
                pitch += .048*sin(32.1*v-2.9*u+p*3.0)
                pitch += tw*edge*.67*sin(2.33*u+2.8*v-4*p+1)
                ox,oz=offsets[-1]
                offsets.append((ox+2*r*cos(pitch)/(M-1),oz+2*r*sin(pitch)/(M-1)))
            cx,cz=offsets[M//2]
            for j,(ox,oz) in enumerate(offsets):
                v=2*j/(M-1)-1
                ox,oz=ox-cx,oz-cz
                # A second, smaller wave runs along the loose edges.
                curl=r*(v*v)*(.20*sin(1.95*u-4*p-1.38*v)+.09*cos(3.05*u-5*p+2.8*v))
                oz += .75*curl
                xx,yy=x+ax*ox+bx*oz, y+ay*ox+by*oz+curl
                def plus(val,spread=42):
                    return .5*(val+sqrt(val*val+spread*spread))
                if mobile:
                    # The low train must not close the eye in portrait crops.
                    train=exp(-((u-16.1)/2.05)**4)+exp(-((u-4.7)/1.9)**4)
                    yy += train*plus(793-yy,54)*(.5+.5*(460-xx)/sqrt((460-xx)**2+60**2))
                    yy += plus(504-yy)*(.5+.5*(266-xx)/sqrt((266-xx)**2+36**2))
                else:
                    yy += plus(94-yy)
                    yy += exp(-((u-16.15)/2.01)**4)*plus(643-yy,76)*(.5+.5*(1285-xx)/sqrt((1285-xx)**2+68**2))
                    xx += plus(738-xx,91)*exp(-((u-12.3)/2.86)**4)
                    yy += plus(658-yy)*(.5+.5*(475-xx)/sqrt((475-xx)**2+67**2))*exp(-((u-3.2)/2.82)**4)
                yield world(xx,yy,z+bz*oz)
    def geometry(phase):
        # Relax the two selvages lengthwise. Widen the smoothing kernel near
        # tight inside bends, so the two surfaces meet in a soft, rolling fold.
        from itertools import accumulate
        grid=list(weave(phase))
        for radius in (9, 11, 9):
            for j in range(M):
                v=2*j/(M-1)-1
                k=round(4+radius*v*v)
                rows=grid[j::M]
                px,py,pz=[list(accumulate(axis,initial=0)) for axis in zip(*rows)]
                for i in range(k,N+1-k):
                    lo,hi=i-k,i+k+1
                    grid[i*M+j]=((px[hi]-px[lo])/(2*k+1),
                                 (py[hi]-py[lo])/(2*k+1),
                                 (pz[hi]-pz[lo])/(2*k+1))
        return grid
    base = geometry(0.)
    faces = []
    for i in range(N):
        for j in range(M-1):
            k=i*M+j
            faces.append((k,k+1,k+1+M,k+M))
    mesh = bpy.data.meshes.new("One uncut silk train")
    mesh.from_pydata(base,[],faces)
    mesh.update()
    band=bpy.data.objects.new(name+" / floating ribbon",mesh)
    scene.collection.objects.link(band)
    band.data.materials.append(crystal)
    for face in mesh.polygons:
        face.use_smooth=True
    band.shape_key_add(name="Wind 00",from_mix=False)
    animation=[]
    with (out/(name+".wave")).open("wb") as stream:
        stream.write(struct.pack("<2i",keys,len(base)))
        for s in range(keys):
            if s:
                key=band.shape_key_add(name="Wind %02d" % s,from_mix=False)
                key.data.foreach_set("co",[v for pt in geometry(tau*s/keys) for v in pt])
                key.value=1
                animation.append(key)
            bpy.context.view_layer.update()
            obj=band.evaluated_get(bpy.context.evaluated_depsgraph_get())
            eval_mesh=obj.to_mesh()
            for v in eval_mesh.vertices:
                stream.write(struct.pack("<6f",*pixel(v.co),*v.normal))
            obj.to_mesh_clear()
            if s: key.value=0
        for s,key in enumerate(animation,1):
            for d in (-1,0,1):
                key.value = 1 if d==0 else 0
                key.keyframe_insert(data_path="value",frame=1+(s+d)*10)
            key.value=0
    for curve in band.data.shape_keys.animation_data.action.fcurves:
        for point in curve.keyframe_points:
            point.interpolation='LINEAR'
    scene.frame_set(1)
    print("SILK", name, N, M, keys, "continuous sections and keys")

    sx, sy, radius = center
    bpy.ops.mesh.primitive_uv_sphere_add(segments=88,ring_count=48,radius=radius/100,
                                        location=world(sx,sy,32))
    orb = bpy.context.object
    orb.name = name+" / suspended sapphire"
    orb.data.materials.append(blue)
    bpy.ops.object.shade_smooth()

    bpy.ops.object.camera_add(location=(0,0,12))
    cam = bpy.context.object
    cam.name = name+" / camera"
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = max(width,height)/100
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = width,height
    scene.render.resolution_percentage = 100
    bpy.ops.object.light_add(type='AREA', location=(-2,2,5))
    key = bpy.context.object
    key.name = name+" / travelling softbox"
    key.data.shape = 'RECTANGLE'
    key.data.energy = 620
    key.data.size, key.data.size_y = 2.4,0.52
    for i in range(0,361,6):
        t = tau*i/360
        # A tilted orbit. Accelerate near the lens and linger at the far turn.
        # Z is measured in camera pixels. The browser uses a 720px focal length.
        arc = t + 0.53*sin(t) + 0.12*sin(2*t)
        dx = 1.10*(cos(arc)-1) - 1.65*sin(arc)
        dy = 0.68*(1-cos(arc)) - 2.02*sin(arc) - 0.22*sin(2*arc)
        dz = 234*sin(arc) + 48*(1-cos(arc)) + 22*sin(2*arc)
        orb.location = world(sx + radius*dx, sy + radius*dy, 32+dz)
        orb.rotation_euler = (0.17*sin(arc),0.28*sin(arc),0.30*(1-cos(arc)))
        orb.keyframe_insert(data_path="location",frame=1+i)
        orb.keyframe_insert(data_path="rotation_euler",frame=1+i)
        key.location = (outer[0]/100-width/200+5*cos(2.35+arc),4*sin(2.35+arc),4+1.35*sin(arc))
        key.keyframe_insert(data_path="location",frame=1+i)

    # Compact mesh stream for the offline C++ rasterizer. The UV phases
    # travel with the polished channels, independently of screen coordinates.
    with (out/(name+".mesh")).open("wb") as fp:
        fp.write(struct.pack("<4i",width,height,1,361))
        for obj,m,n in [(band,M,N)]:
            mesh = obj.data
            mesh.calc_loop_triangles()
            fp.write(struct.pack("<2i",len(mesh.vertices),len(mesh.loop_triangles)))
            for v in mesh.vertices:
                fp.write(struct.pack("<8f",*pixel(v.co),*v.normal,(v.index//m)/n,(v.index%m)/(m-1)))
            for tri in mesh.loop_triangles:
                fp.write(struct.pack("<3i",*tri.vertices))
        for frame in range(1,362):
            scene.frame_set(frame)
            fp.write(struct.pack("<9f", *pixel(orb.location),*orb.rotation_euler,*pixel(key.location)))
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str((out/(name+".blend")).resolve()),compress=True)
    print("MODELED",name, len(band.data.vertices),len(orb.data.vertices))
    for obj in [orb,band,cam,key]:
        bpy.data.objects.remove(obj,do_unlink=True)


film("wide",1586,992,(1100,445,316,340,-30),(1160,429,54.5))
film("tall",506,1024,(338,699,205,208,-40),(355,696,39),True)
