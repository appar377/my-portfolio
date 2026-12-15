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
