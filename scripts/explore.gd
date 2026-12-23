extends Node3D

const EYE := 1.73
const LIMIT := 1400.0
const LENGTH := 15.0
const START := Vector2(-8.,40.5)
const FINISH := Vector2(4.,-40.)
@onready var land := $Land
@onready var camera: Camera3D = $Camera
var seconds := 0.0
var flying := false
var playing := false
var velocity := Vector3.ZERO
var vertical := 0.0
var on_ground := true
var automated := false
var start_height: float
var end_height: float
var scenery := preload("res://scripts/landmarks.gd").new()
var ledger := preload("res://scripts/chronicle.gd").new()
var wait_for_e := false

func _ready() -> void:
	if land.mesh==null or not scenery.load_world(land):
		set_process(false)
		set_process_unhandled_input(false)
		get_tree().quit(1)
		return
	add_child(scenery)
	add_child(ledger)
	ledger.look_at_city.connect(city_view)
	start_height = land.ground(START.x,START.y)+EYE
	end_height = land.ground(FINISH.x,FINISH.y)+EYE
	reset()

func reset() -> void:
	place(START,Vector2(4.3,0.))
	clock_at(0.)

func city_view() -> void:
	place(START,Vector2(19.,rad_to_deg(scenery.facing)))
	ledger.hint_time=0.

func place(point: Vector2, angles: Vector2) -> void:
	playing = false
	flying = false
	velocity = Vector3.ZERO
	vertical = 0.0
	on_ground = true
	camera.position = Vector3(point.x,land.ground(point.x,point.y)+EYE,point.y)
	camera.rotation_degrees = Vector3(angles.x,angles.y,0.)
	camera.fov = 58.

func clock_at(t: float) -> void:
	seconds = t
	RenderingServer.global_shader_parameter_set("world_time", t)

# A repeatable one-take camera move. Height uses world coordinates so the
# cinematic lens does not bob as individual ground triangles pass below it.
func film(t: float) -> void:
	clock_at(t)
	var reveal := smoothstep(0.,4.25,t)
	var drift := smoothstep(3.2,14.6,t)
	var travel := smoothstep(4.1,14.15,t)
	var lift := smoothstep(3.6,8.4,t)
	var drop := smoothstep(7.35,14.2,t)
	var swell := sin(PI*drift)
	camera.position = Vector3(
		lerpf(-5.,START.x,reveal)+12.*drift-3.1*swell,
		lerpf(12.90,start_height,reveal)+4.55*lift-(start_height+4.55-end_height)*drop,
		lerpf(56.,START.y,reveal)+(FINISH.y-START.y)*travel)
	camera.rotation_degrees = Vector3(
		lerpf(-5.5,4.3,reveal)-8.*smoothstep(4.5,8.5,t)+7.7*smoothstep(8.6,14.4,t),
		lerpf(8.,0.,reveal)+2.*drift-4.*swell,0.)
	camera.fov = 58.-3.1*swell

func _notification(what: int) -> void:
	if what==NOTIFICATION_APPLICATION_FOCUS_OUT and not automated:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE

func _unhandled_input(event: InputEvent) -> void:
	if automated: return
	if ledger.veil.visible:
		if event is InputEventKey and event.pressed and not event.echo and event.physical_keycode in [KEY_E,KEY_ESCAPE]:
			wait_for_e=true
			ledger.close()
		return
	if event is InputEventKey and event.pressed and not event.echo:
		match event.physical_keycode:
			KEY_E:
				if not playing and scenery.near_stone(camera.position):
					velocity=Vector3.ZERO
					wait_for_e=true
					ledger.open()
			KEY_4: city_view()
			KEY_ESCAPE:
				if playing: reset()
				Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
			KEY_F11:
				var mode := DisplayServer.window_get_mode()
				DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if mode==DisplayServer.WINDOW_MODE_FULLSCREEN else DisplayServer.WINDOW_MODE_FULLSCREEN)
			KEY_1,KEY_R: reset()
			KEY_2: place(FINISH,Vector2(4.,2.))
			KEY_3:
				place(Vector2(-5.,31.),Vector2(-12.,-3.))
				camera.position.y = 56.
				flying = true
			KEY_C:
				ledger.prompt.hide()
				if playing: reset()
				else:
					reset()
					playing = true
					film(0.)
			KEY_F:
				if not playing:
					flying = not flying
					vertical = 0.
					velocity = Vector3.ZERO
					on_ground = false
					if not flying:
						var here := camera.position
						camera.position.y = maxf(here.y,maxf(land.ground(here.x,here.z),scenery.collide(here,here,false).z)+EYE)
			KEY_SPACE:
				if not playing and not flying and on_ground:
					vertical = 5.1
					on_ground = false
	if event is InputEventMouseButton and event.button_index==MOUSE_BUTTON_LEFT and event.pressed:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	if event is InputEventMouseMotion and Input.mouse_mode==Input.MOUSE_MODE_CAPTURED and not playing:
		camera.rotation.y -= event.screen_relative.x*.0022
		camera.rotation.x = clampf(camera.rotation.x-event.screen_relative.y*.0022,-1.48,1.48)

func held(key: Key) -> float:
	return 1. if Input.is_physical_key_pressed(key) else 0.

func _process(delta: float) -> void:
	if automated or ledger.veil.visible: return
	if playing:
		film(minf(seconds+delta,LENGTH))
		if seconds>=LENGTH: place(FINISH,Vector2(4.,2.))
		return
	clock_at(seconds+delta)
	ledger.update_hint(scenery.near_stone(camera.position),delta)
	if held(KEY_E)==0.: wait_for_e=false
	var dt := minf(delta,.05)
	var x := held(KEY_D)-held(KEY_A)
	var z := held(KEY_S)-held(KEY_W)
	var up := 0.
	var speed := 4.4 if held(KEY_SHIFT)<.5 else 9.4
	var direction := Basis(Vector3.UP,camera.rotation.y)
	if flying:
		up = maxf(0. if wait_for_e else held(KEY_E),held(KEY_SPACE))-held(KEY_Q)
		direction = camera.basis
		speed *= 3.4
	var input := (direction*Vector3(x,0.,z)+Vector3.UP*up).limit_length(1.)
	advance(input*speed,dt)

func advance(wanted: Vector3, dt: float) -> void:
	velocity = velocity.lerp(wanted,1.-exp(-dt*(5.0 if flying else 16.)))
	var pos := camera.position+velocity*dt
	var xz := Vector2(pos.x,pos.z).limit_length(LIMIT)
	pos.x = xz.x
	pos.z = xz.y
	var hit := scenery.collide(camera.position,pos,flying)
	pos.x=hit.x
	pos.z=hit.y
	var level: float = maxf(land.ground(pos.x,pos.z),hit.z)+EYE
	if flying:
		pos.y = clampf(pos.y,level-.80,minf(640.,hit.w))
	else:
		# Block steep uphill faces, slide on the ground, fall when leaving a ledge.
		var rise := level-camera.position.y
		var horizontal := Vector2(velocity.x,velocity.z).length()*dt
		if rise>maxf(.06,horizontal*1.06) and (on_ground or vertical<=0.):
			pos.x = camera.position.x
			pos.z = camera.position.z
			level = maxf(land.ground(pos.x,pos.z),scenery.collide(camera.position,pos,false).z)+EYE
		vertical = maxf(vertical-16.*dt,-46.)
		pos.y += vertical*dt
		if pos.y>hit.w:
			pos.y=hit.w
			vertical=0.
		if pos.y<=level or (on_ground and pos.y<level+horizontal+.018):
			pos.y = level
			vertical = 0.
			on_ground = true
		else:
			on_ground = false
	camera.position = pos
