@tool
extends MeshInstance3D

const DATA := "res://world/first.land"
const ShaderLand := preload("res://materials/ground.gdshader")
const ShaderSky := preload("res://materials/sky.gdshader")
var vertices := PackedVector3Array()
var triangles := PackedInt32Array()
var grid_radius := PackedFloat32Array()
var side: int

func _ready() -> void:
	var file := FileAccess.open(DATA, FileAccess.READ)
	if not file or file.get_buffer(4).get_string_from_ascii()!="AS01":
		push_error("Missing or invalid land data.")
		return
	var count := file.get_32()
	var nindices := file.get_32()
	side = file.get_32()
	# Guard dimensions before allocating buffers, including in release builds.
	if side<3 or side>2049 or count!=side*side or nindices!=6*(side-1)*(side-1):
		push_error("Invalid land dimensions.")
		return
	if file.get_length()!=16+36*count+4*side+4*nindices:
		push_error("Unexpected land data size.")
		return
	var v := file.get_buffer(count*12).to_float32_array()
	var c := file.get_buffer(count*16).to_float32_array()
	var u := file.get_buffer(count*8).to_float32_array()
	grid_radius = file.get_buffer(side*4).to_float32_array()
	triangles = file.get_buffer(nindices*4).to_int32_array()
	file.close()

	vertices.resize(count)
	var colors := PackedColorArray()
	colors.resize(count)
	var uv := PackedVector2Array()
	uv.resize(count)
	for i in count:
		vertices[i] = Vector3(v[i*3], v[i*3+1], v[i*3+2])
		colors[i] = Color(c[i*4], c[i*4+1], c[i*4+2], c[i*4+3])
		uv[i] = Vector2(u[i*2], u[i*2+1])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = vertices
	arrays[Mesh.ARRAY_COLOR] = colors
	arrays[Mesh.ARRAY_TEX_UV] = uv
	arrays[Mesh.ARRAY_INDEX] = triangles
	var surface := ArrayMesh.new()
	surface.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var material := ShaderMaterial.new()
	material.shader = ShaderLand
	surface.surface_set_material(0,material)
	mesh = surface
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var atmosphere := Environment.new()
	atmosphere.background_mode = Environment.BG_SKY
	var sky_mat := ShaderMaterial.new()
	sky_mat.shader = ShaderSky
	var clouds := FileAccess.get_file_as_bytes("res://world/cumulus.mist")
	var texture_data := clouds.decompress(8192*1152*2,FileAccess.COMPRESSION_DEFLATE)
	if texture_data.size()!=8192*1152*2:
		push_error("Invalid sky data.")
		return
	var dome := Image.create_from_data(8192,1152,false,Image.FORMAT_RG8,texture_data)
	dome.generate_mipmaps()
	sky_mat.set_shader_parameter("cumulus",ImageTexture.create_from_image(dome))
	atmosphere.sky = Sky.new()
	atmosphere.sky.sky_material = sky_mat
	atmosphere.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	atmosphere.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	var env := WorldEnvironment.new()
	env.environment = atmosphere
	add_child(env)

# Sample the drawn triangles themselves, so the walk camera stays on the same
# surface even at the irregular edges where the grid widens.
func ground(x: float, z: float) -> float:
	var dist := sqrt(x*x+z*z)
	var cell := maxi(0,grid_radius.bsearch(dist)-1)
	var radius := cell+inverse_lerp(grid_radius[cell],grid_radius[cell+1],dist)
	var coord := Vector2(x,z).normalized()*radius
	var col := floori(coord.x)+(side>>1)
	var row := floori(coord.y)+(side>>1)
	for j in range(maxi(row-1,0), mini(row+2,side-1)):
		for i in range(maxi(col-1,0), mini(col+2,side-1)):
			var t := 6*(j*(side-1)+i)
			for k in [t,t+3]:
				var a := vertices[triangles[k]]
				var b := vertices[triangles[k+1]]-a
				var c := vertices[triangles[k+2]]-a
				var f := Vector2(x-a.x,z-a.z)
				var det := b.x*c.z-b.z*c.x
				var u := (f.x*c.z-f.y*c.x)/det
				var v := (f.y*b.x-f.x*b.z)/det
				if u>=-0.00002 and v>=-0.00002 and u+v<=1.00002:
					return a.y+u*b.y+v*c.y
	push_warning("Outside terrain: %s %s" % [x,z])
	return 0.0
