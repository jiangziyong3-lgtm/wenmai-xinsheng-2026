import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');print('NEWS',[(o.name,[(g.name) for g in o.vertex_groups]) for o in bpy.data.objects if o.type=='MESH' and ('皱褶' in o.name or '红绗袖' in o.name or '皮护腕' in o.name)]);print('DUPS',[o.name for o in bpy.data.objects if o.type=='MESH' and o.name.endswith('.001') and ('皮护腕' in o.name)])
