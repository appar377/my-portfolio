"""Model the fluted band, the lower return, and a suspended sapphire in Blender.
Orthographic camera units are 100px. Keep the two art directions independent.
Run with blender -b --factory-startup --python optics/model.py.
"""
from math import sin, cos, tau, sqrt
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


crystal = glass("Optical glass", (0.82, 0.925, 1), 1.52)
blue = glass("Blue glass", (0.012, 0.052, 0.81), 1.61)


def film(name, width, height, outer, inner, center, mobile=False):
    def world(x, y, z):
        return ((x - width/2)/100, (height/2 - y)/100, z/100)
    def pixel(v):
        return (width/2+100*v.x, height/2-100*v.y, 100*v.z)

    def lens(t, v):
        # Extruded elliptical section with twelve polish channels. The major
        # circle turns in depth. The near and far sides are not coplanar.
        fraction = (1 - cos(v)) / 2
        cx, cy, rx, ry, shear = [x+(y-x)*fraction for x, y in zip(outer, inner)]
        rib = 0.006 * (outer[2]-inner[2]) * sin(12*tau*fraction)
        x = cx + (rx+rib)*cos(t) + shear*sin(t)
        y = cy + (ry+rib)*sin(t)
        z = -0.65*outer[2]*cos(t) + 0.06*outer[2]*sin(t)
        z += (0.60*(outer[2]-inner[2]) + rib*2)*sin(v)
        return world(x, y, z)

    def sweep(t, v):
        # Cubic rail turns around the front foot of the ring.
        p = ((-100,928),(-20,825),(208,916),(407,864)) if mobile else (
             (182,1084),(286,665),(846,772),(1172,744))
        k = 1 - t
        x, y = [k**3*a+3*k*k*t*b+3*k*t*t*c+t**3*d for a,b,c,d in zip(*p)]
        dx, dy = [3*k*k*(b-a)+6*k*t*(c-b)+3*t*t*(d-c) for a,b,c,d in zip(*p)]
        norm = sqrt(dx*dx+dy*dy)
        r = (33 if mobile else 56+58*k**5)*(1+0.011*cos(28*v))
        return world(x - dy/norm*r*cos(v), y+dx/norm*r*cos(v), r*sin(v)+200*k-120*t)

    def solid(label, func, n, m, closed):
        verts = [func(tau*i/n if closed else i/n,tau*j/m)
                 for i in range(n if closed else n+1) for j in range(m)]
        faces = []
        for i in range(n):
            for j in range(m):
                a = i*m+j
                b = ((i+1) % n if closed else (i+1))*m+j
                d = (j+1) % m - j
                faces.append((a,a+d,b+d,b))
        mesh = bpy.data.meshes.new(label)
        mesh.from_pydata(verts,[],faces)
        mesh.update()
        obj = bpy.data.objects.new(label, mesh)
        scene.collection.objects.link(obj)
        obj.data.materials.append(crystal)
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        return obj

    band = solid(name+" / fluted lens",lens,320,160,True)
    rail = solid(name+" / return",sweep,152,96,False)

    # Shape keys make the glass loop a flexible three-dimensional ribbon.
    # Anchor its foot in the lower rail. The travelling, out-of-phase waves
    # move the two rims independently, changing both thickness and normals.
    base_key = band.shape_key_add(name="Optical reference", from_mix=False)
    flutter_frames = 36
    def ribbon(phase):
        yaw = 0.49*sin(phase*2+0.38*sin(phase))
        pitch = 0.22*sin(phase*3-0.35*sin(phase))
        roll = 0.15*sin(phase*2) + 0.085*sin(phase)
        scale = 0.91 if mobile else 1
        for i in range(320):
            t = tau*i/320
            # Free crest, damp the glass by the base. Avoid a screen-space
            # deformation by rebuilding each cross-section in the local frame.
            anchor = min(1.0,max(0.0,(0.94-sin(t))*1.09))
            anchor = anchor*anchor*(3-2*anchor)
            w = anchor * scale
            crest = (0.09*sin(2*t-3*phase)+0.045*sin(3*t+2*phase))*sin(phase)
            radial = outer[2]*crest*w
            tw = (0.11*sin(2*t+phase*3)*sin(phase)+0.06*sin(2*phase))*w
            for j in range(160):
                idx = i*160+j
                a,b,c = pixel(base_key.data[idx].co)
                x,y = a-outer[0], b-outer[1]
                half = 0.5*(1-cos(tau*j/160))
                shoulder = (half-0.5)*(outer[2]-inner[2])
                x += radial*cos(t)
                y += radial*sin(t)
                c += w*outer[2]*(0.11*sin(3*t-phase*4)*sin(phase)+0.055*sin(3*phase))
                c += shoulder*tw*2
                # Yaw about the shallow axis of the existing elliptical lens.
                # Limit the X compression, so the opening stays clear.
                rot = yaw*w
                x,c = x*cos(rot)-c*sin(rot), x*sin(rot)+c*cos(rot)
                rot = pitch*w
                y,c = y*cos(rot)-c*sin(rot), y*sin(rot)+c*cos(rot)
                rot = roll*w
                x,y = x*cos(rot)-y*sin(rot), y*cos(rot)+x*sin(rot)
                x += outer[2]*w*(0.096*sin(phase*2)+0.071*sin(phase))
                y += outer[3]*w*(0.088*sin(phase*3)+0.082*sin(phase*2))
                # An asymmetric soft constraint leaves space for the title.
                inc = x-(a-outer[0])
                if inc<0 and not mobile:
                    x = (a-outer[0])+inc/(1-0.012*inc)
                if mobile:
                    x = a-outer[0]+inc*0.75
                    rise = y-(b-outer[1])
                    if rise<0:
                        y = b-outer[1]+rise/(1-0.018*rise)
                yield world(outer[0]+x,outer[1]+y,c)

    # Sample evaluated Blender normals, not a morph of the finished image.
    # The C++ renderer samples this cyclic spline at every exposure.
    band.data.update()
    shape_keys = []
    with (out/(name+".wave")).open("wb") as stream:
        stream.write(struct.pack("<2i",flutter_frames,len(band.data.vertices)))
        for s in range(flutter_frames):
            if s:
                key = band.shape_key_add(name="Wave %02d" % s, from_mix=False)
                for i,co in enumerate(ribbon(tau*s/flutter_frames)):
                    key.data[i].co = co
                shape_keys.append(key)
                key.value = 1
            bpy.context.view_layer.update()
            obj = band.evaluated_get(bpy.context.evaluated_depsgraph_get())
            mesh = obj.to_mesh()
            for v in mesh.vertices:
                stream.write(struct.pack("<6f", *pixel(v.co), *v.normal))
            obj.to_mesh_clear()
            if s:
                key.value = 0
        for s,key in enumerate(shape_keys,1):
            for d in (-1,0,1):
                key.value = 1 if d==0 else 0
                key.keyframe_insert(data_path="value",frame=1+(s+d)*10)
            key.value = 0
    for curve in band.data.shape_keys.animation_data.action.fcurves:
        for pt in curve.keyframe_points:
            pt.interpolation = 'LINEAR'
    scene.frame_set(1)
    print("WAVE", name, flutter_frames, len(base_key.data), "cyclic sample range 1..361")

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
        fp.write(struct.pack("<4i",width,height,2,361))
        for obj,m,n in [(band,160,320),(rail,96,152)]:
            mesh = obj.data
            mesh.calc_loop_triangles()
            fp.write(struct.pack("<2i",len(mesh.vertices),len(mesh.loop_triangles)))
            for v in mesh.vertices:
                fp.write(struct.pack("<8f",*pixel(v.co),*v.normal,(v.index//m)/n,(v.index%m)/m))
            for tri in mesh.loop_triangles:
                fp.write(struct.pack("<3i",*tri.vertices))
        for frame in range(1,362):
            scene.frame_set(frame)
            fp.write(struct.pack("<9f", *pixel(orb.location),*orb.rotation_euler,*pixel(key.location)))
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str((out/(name+".blend")).resolve()),compress=True)
    print("MODELED",name, len(band.data.vertices),len(rail.data.vertices),len(orb.data.vertices))
    for obj in [orb,band,rail,cam,key]:
        bpy.data.objects.remove(obj,do_unlink=True)


film("wide",1586,992,(1100,445,316,340,-30),(1103,443,170,253,-32),(1160,429,54.5))
film("tall",506,1024,(338,699,205,208,-40),(333,701,105,146,-35),(355,696,39),True)
