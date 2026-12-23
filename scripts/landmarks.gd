extends MeshInstance3D

const CITY := preload("res://materials/landmarks.gdshader")
var groups: Array
var stone: Vector3
var facing: float

func load_world(land: MeshInstance3D) -> bool:
	var file := FileAccess.get_file_as_bytes("res://world/landmarks.grove")
	var data := file.decompress_dynamic(16*1024*1024,FileAccess.COMPRESSION_DEFLATE)
	if data.size()<16 or data.decode_u32(0)!=0x31464349: return false
	var n := data.decode_u32(4)
	var m := data.decode_u32(8)
	var start := 16+data.decode_u32(12)
	var atlas := start+4*(n+m)
	if start<16+6*n or atlas+2097152>=data.size(): return false
	var positions := PackedVector3Array()
	var colors := PackedColorArray()
	positions.resize(n)
	colors.resize(n)
	var p := Vector3i.ZERO
	for i in n:
		var k := 16+i*6
		p+=Vector3i(data.decode_s16(k),data.decode_s16(k+2),data.decode_s16(k+4))
		positions[i]=Vector3(p)*.01
		k=start+i*4
		colors[i]=Color8(data[k],data[k+1],data[k+2],data[k+3])
	var indices := data.slice(start+4*n,atlas).to_int32_array()
	for i in range(1,m): indices[i]+=indices[i-1]
	var relief := Image.create_from_data(1024,2048,false,Image.FORMAT_R8,data.slice(atlas,atlas+2097152))
	var shadow := ImageTexture.create_from_image(relief)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX]=positions
	arrays[Mesh.ARRAY_COLOR]=colors
	arrays[Mesh.ARRAY_INDEX]=indices
	var result := ArrayMesh.new()
	result.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	var material := ShaderMaterial.new()
	material.shader=CITY
	material.set_shader_parameter("relief",shadow)
	result.surface_set_material(0,material)
	land.mesh.surface_get_material(0).set_shader_parameter("relief",shadow)
	mesh=result
	cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	groups=JSON.parse_string(data.slice(atlas+2097152).get_string_from_utf8())
	stone=Vector3(groups[0].x,groups[0].y,groups[0].z)
	facing=atan2(groups[1].s,groups[1].c)
	return true

func near_stone(p: Vector3) -> bool:
	var d := p-stone
	return Vector2(d.x,d.z).length()<=5.8 and absf(d.y-1.8)<3.5

# Return adjusted x,z, floor and ceiling. Resolve each rotated course in its
# own space so walking glides along the walls and can cross under bridges.
func collide(old: Vector3, pos: Vector3, flying: bool) -> Vector4:
	var lower := -INF
	var upper := INF
	var at := Vector2(pos.x,pos.z)
	for g in groups:
		var origin := Vector2(g.x,g.z)
		if at.distance_squared_to(origin)>(36. if g.name=="stone" else 40000.): continue
		var axis := Vector2(g.c,-g.s)
		var front := Vector2(g.s,g.c)
		var previous := Vector2(old.x,old.z)-origin
		var ox := previous.dot(axis)
		var oz := previous.dot(front)
		var u := (at-origin).dot(axis)
		var v := (at-origin).dot(front)
		for box in g.boxes:
			var a: float=box[0]
			var c: float=box[2]
			if u<=a-.32 or u>=c+.32: continue
			var b: float=box[1]
			var d: float=box[3]
			if v<=b-.32 or v>=d+.32: continue
			var ramp: bool=box.size()==7
			if ramp and (v<b or v>d): continue
			var top: float=box[5]
			if ramp: top=lerpf(top,box[6],(v-b)/(d-b))
			if old.y>=top+(.91 if flying else 1.4) or (ramp and ox>=a-.321 and ox<=c+.321):
				lower=maxf(lower,top)
			elif old.y<=box[4]-.13: upper=minf(upper,box[4]-.14)
			elif ox<=a-.319: u=a-.32
			elif ox>=c+.319: u=c+.32
			elif oz<=b-.319: v=b-.32
			elif oz>=d+.319: v=d+.32
			else: lower=maxf(lower,top)
		at=origin+axis*u+front*v
	return Vector4(at.x,at.y,lower,upper)
