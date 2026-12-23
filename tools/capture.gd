extends SceneTree
# godot --path . --script res://tools/capture.gd -- <destination> <width> <fps> <mode>
# stills: save the opening view, floor, and 1-second samples. movie: all frames.
var canvas: SubViewport
var stage
var dest: String
var fps: int

func _initialize() -> void:
	go.call_deferred()

func go() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size()<4:
		quit(1)
		return
	dest = args[0]
	var width := int(args[1])
	fps = int(args[2])
	canvas = SubViewport.new()
	canvas.size = Vector2i(width,roundi(width*9./16.))
	canvas.msaa_3d = Viewport.MSAA_4X
	canvas.use_debanding = true
	canvas.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	canvas.own_world_3d = true
	root.add_child(canvas)
	stage = load("res://FirstLand.tscn").instantiate()
	stage.automated = true
	canvas.add_child(stage)
	for j in 5: await RenderingServer.frame_post_draw
	var mode := args[3]
	if mode=="landmarks":
		await snap("ridge")
		stage.city_view()
		await snap("city")
		for i in 600: stage.advance(-Basis(Vector3.UP,stage.camera.rotation.y).z*9.4,1./60)
		await snap("road")
		stage.reset()
		stage.camera.look_at(stage.scenery.stone+Vector3.UP*3.)
		for i in 106: stage.advance(-Basis(Vector3.UP,stage.camera.rotation.y).z*4.4,1./60)
		stage.ledger.open()
		for j in 5: await RenderingServer.frame_post_draw
		await snap("comments")
	elif mode!="movie":
		await snap("ridge")
		stage.place(stage.FINISH,Vector2(4.,2.))
		await snap("valley")
		if mode=="stills":
			for j in 16:
				stage.film(float(j))
				await snap("time%02d"%j)
	else:
		var start := Time.get_ticks_msec()
		for j in int(fps*stage.LENGTH):
			stage.film(float(j)/fps)
			await RenderingServer.frame_post_draw
			var img := canvas.get_texture().get_image()
			var err := img.save_jpg(dest.path_join("a%04d.jpg"%j),.994)
			if err!=OK:
				printerr("Frame ",j," failed with ",err)
				quit(2)
				return
			if j%fps==0: print("Frame ",j,"   ",Time.get_ticks_msec()-start,"ms")
		print("RENDER OK ",int(fps*stage.LENGTH))
	quit()

func snap(label: String) -> void:
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var img := canvas.get_texture().get_image()
	print("View ", label, " at ",stage.camera.position)
	var err := img.save_png(dest.path_join(label+".png"))
	if label in ["city","ridge"]:
		img.save_webp(dest.path_join(label+".webp"),true,.91)
	if err!=OK: printerr(err)
