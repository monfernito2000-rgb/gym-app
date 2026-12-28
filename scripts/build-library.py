# Generates src/data/exercises.json from a compact table. Run: python3 scripts/build-library.py
import json
C, I = 'compound', 'isolation'
BL, BU, DB, MA, CA, BW = 'barbell_lower', 'barbell_upper', 'dumbbell', 'machine', 'cable', 'bodyweight'
rows = [
 # id, name, pattern, type, loadType, equipment, primary, secondary, unilateral, stress, priority
 ('back_squat','Barbell back squat','squat',C,BL,['barbell','squat_rack'],['quads','glutes'],['adductors','lower_back'],0,['knee','lower_back'],1),
 ('front_squat','Barbell front squat','squat',C,BL,['barbell','squat_rack'],['quads'],['glutes','upper_back'],0,['knee','wrist'],2),
 ('leg_press','Leg press','squat',C,MA,['leg_press'],['quads','glutes'],['adductors'],0,['knee'],2),
 ('hack_squat','Hack squat (machine)','squat',C,MA,['hack_squat'],['quads'],['glutes'],0,['knee'],3),
 ('smith_squat','Smith machine squat','squat',C,MA,['smith_machine'],['quads','glutes'],['adductors'],0,['knee'],4),
 ('goblet_squat','Goblet squat','squat',C,DB,['dumbbells'],['quads','glutes'],['abs'],0,['knee'],3),
 ('box_pistol_squat','Box pistol squat','squat',C,BW,[],['quads','glutes'],['abs'],1,['knee'],4),
 ('bodyweight_squat','Bodyweight squat','squat',C,BW,[],['quads','glutes'],[],0,['knee'],5),

 ('deadlift','Conventional deadlift','hinge',C,BL,['barbell'],['hamstrings','glutes','lower_back'],['quads','upper_back'],0,['lower_back'],1),
 ('rdl','Romanian deadlift','hinge',C,BL,['barbell'],['hamstrings','glutes'],['lower_back'],0,['lower_back'],1),
 ('sumo_deadlift','Sumo deadlift','hinge',C,BL,['barbell'],['glutes','hamstrings'],['quads','adductors','lower_back'],0,['lower_back'],3),
 ('good_morning','Good morning','hinge',C,BL,['barbell','squat_rack'],['hamstrings'],['glutes','lower_back'],0,['lower_back'],4),
 ('hip_thrust','Barbell hip thrust','hinge',C,BL,['barbell','bench'],['glutes'],['hamstrings'],0,[],2),
 ('db_rdl','Dumbbell Romanian deadlift','hinge',C,DB,['dumbbells'],['hamstrings','glutes'],['lower_back'],0,['lower_back'],2),
 ('sl_db_rdl','Single-leg dumbbell RDL','hinge',C,DB,['dumbbells'],['hamstrings','glutes'],['lower_back'],1,[],3),
 ('db_hip_thrust','Dumbbell hip thrust','hinge',C,DB,['dumbbells','bench'],['glutes'],['hamstrings'],0,[],3),
 ('cable_pull_through','Cable pull-through','hinge',C,CA,['cable'],['glutes','hamstrings'],[],0,[],3),
 ('back_extension','45° back extension','hinge',C,MA,['back_extension'],['glutes','hamstrings'],['lower_back'],0,[],3),
 ('glute_bridge','Glute bridge','hinge',C,BW,[],['glutes'],['hamstrings'],0,[],4),
 ('sl_glute_bridge','Single-leg glute bridge','hinge',C,BW,[],['glutes'],['hamstrings'],1,[],4),
 ('sl_rdl_bw','Single-leg RDL (bodyweight)','hinge',C,BW,[],['hamstrings','glutes'],['lower_back'],1,[],4),

 ('bulgarian_split_squat','Bulgarian split squat','lunge',C,DB,['dumbbells','bench'],['quads','glutes'],['adductors'],1,['knee'],1),
 ('db_walking_lunge','Dumbbell walking lunge','lunge',C,DB,['dumbbells'],['quads','glutes'],['adductors'],1,['knee'],2),
 ('db_reverse_lunge','Dumbbell reverse lunge','lunge',C,DB,['dumbbells'],['quads','glutes'],['adductors'],1,['knee'],2),
 ('db_step_up','Dumbbell step-up','lunge',C,DB,['dumbbells','bench'],['quads','glutes'],[],1,['knee'],3),
 ('bw_split_squat','Split squat (bodyweight)','lunge',C,BW,[],['quads','glutes'],['adductors'],1,['knee'],3),
 ('bw_reverse_lunge','Reverse lunge (bodyweight)','lunge',C,BW,[],['quads','glutes'],['adductors'],1,['knee'],3),

 ('bench_press','Barbell bench press','h_push',C,BU,['barbell','bench'],['chest'],['triceps','front_delts'],0,['shoulder'],1),
 ('incline_bench','Incline barbell bench press','h_push',C,BU,['barbell','bench'],['chest'],['front_delts','triceps'],0,['shoulder'],2),
 ('close_grip_bench','Close-grip bench press','h_push',C,BU,['barbell','bench'],['triceps','chest'],['front_delts'],0,['elbow'],3),
 ('db_bench','Dumbbell bench press','h_push',C,DB,['dumbbells','bench'],['chest'],['triceps','front_delts'],0,['shoulder'],1),
 ('db_incline_bench','Incline dumbbell press','h_push',C,DB,['dumbbells','bench'],['chest'],['front_delts','triceps'],0,['shoulder'],2),
 ('machine_chest_press','Machine chest press','h_push',C,MA,['chest_press'],['chest'],['triceps','front_delts'],0,[],2),
 ('dips','Dips','h_push',C,BW,['dip_bars'],['chest','triceps'],['front_delts'],0,['shoulder'],3),
 ('push_up','Push-up','h_push',C,BW,[],['chest'],['triceps','front_delts','abs'],0,['wrist'],2),
 ('feet_up_push_up','Feet-elevated push-up','h_push',C,BW,[],['chest'],['triceps','front_delts'],0,['wrist','shoulder'],3),
 ('diamond_push_up','Diamond push-up','h_push',C,BW,[],['triceps'],['chest','front_delts'],0,['wrist','elbow'],4),

 ('ohp','Standing overhead press','v_push',C,BU,['barbell'],['front_delts'],['triceps','side_delts','abs'],0,['shoulder','lower_back'],1),
 ('seated_db_press','Seated dumbbell shoulder press','v_push',C,DB,['dumbbells','bench'],['front_delts'],['triceps','side_delts'],0,['shoulder'],1),
 ('machine_shoulder_press','Machine shoulder press','v_push',C,MA,['shoulder_press'],['front_delts'],['triceps','side_delts'],0,['shoulder'],2),
 ('arnold_press','Arnold press','v_push',C,DB,['dumbbells'],['front_delts'],['side_delts','triceps'],0,['shoulder'],3),
 ('landmine_press','Half-kneeling landmine press','v_push',C,BU,['barbell'],['front_delts'],['chest','triceps'],1,[],3),
 ('pike_push_up','Pike push-up','v_push',C,BW,[],['front_delts'],['triceps','side_delts'],0,['shoulder','wrist'],3),

 ('barbell_row','Barbell bent-over row','h_pull',C,BU,['barbell'],['upper_back','lats'],['biceps','rear_delts','lower_back'],0,['lower_back'],1),
 ('db_row','One-arm dumbbell row','h_pull',C,DB,['dumbbells','bench'],['lats','upper_back'],['biceps','rear_delts'],1,[],1),
 ('cable_row','Seated cable row','h_pull',C,CA,['cable_row'],['upper_back','lats'],['biceps','rear_delts'],0,[],1),
 ('chest_supported_row','Chest-supported dumbbell row','h_pull',C,DB,['dumbbells','bench'],['upper_back'],['lats','rear_delts','biceps'],0,[],2),
 ('machine_row','Machine row','h_pull',C,MA,['row_machine'],['upper_back','lats'],['biceps','rear_delts'],0,[],2),
 ('inverted_row','Inverted row (low bar or table)','h_pull',C,BW,[],['upper_back','lats'],['biceps','rear_delts'],0,[],2),

 ('pull_up','Pull-up','v_pull',C,BW,['pullup_bar'],['lats'],['biceps','upper_back'],0,['shoulder'],1),
 ('chin_up','Chin-up','v_pull',C,BW,['pullup_bar'],['lats','biceps'],['upper_back'],0,['elbow'],2),
 ('lat_pulldown','Lat pulldown','v_pull',C,CA,['lat_pulldown'],['lats'],['biceps','upper_back'],0,[],1),
 ('close_grip_pulldown','Close-grip lat pulldown','v_pull',C,CA,['lat_pulldown'],['lats'],['biceps','upper_back'],0,[],2),
 ('straight_arm_pulldown','Straight-arm pulldown','v_pull',I,CA,['cable'],['lats'],[],0,[],4),
 ('db_pullover','Dumbbell pullover','v_pull',I,DB,['dumbbells','bench'],['lats'],['chest'],0,['shoulder'],4),

 ('db_curl','Dumbbell curl','isolation',I,DB,['dumbbells'],['biceps'],[],0,[],1),
 ('barbell_curl','Barbell curl','isolation',I,BU,['barbell'],['biceps'],[],0,['wrist','elbow'],2),
 ('hammer_curl','Hammer curl','isolation',I,DB,['dumbbells'],['biceps'],[],0,[],2),
 ('cable_curl','Cable curl','isolation',I,CA,['cable'],['biceps'],[],0,[],2),
 ('incline_db_curl','Incline dumbbell curl','isolation',I,DB,['dumbbells','bench'],['biceps'],[],0,[],3),
 ('machine_preacher_curl','Machine preacher curl','isolation',I,MA,['preacher_curl'],['biceps'],[],0,['elbow'],3),

 ('cable_pushdown','Cable triceps pushdown','isolation',I,CA,['cable'],['triceps'],[],0,[],1),
 ('overhead_cable_ext','Overhead cable triceps extension','isolation',I,CA,['cable'],['triceps'],[],0,['elbow','shoulder'],2),
 ('skull_crusher','Skull crusher','isolation',I,BU,['barbell','bench'],['triceps'],[],0,['elbow'],2),
 ('db_overhead_ext','Dumbbell overhead triceps extension','isolation',I,DB,['dumbbells'],['triceps'],[],0,['elbow','shoulder'],2),
 ('db_kickback','Dumbbell triceps kickback','isolation',I,DB,['dumbbells'],['triceps'],[],1,[],4),
 ('bench_dip','Bench dip','isolation',I,BW,[],['triceps'],['front_delts'],0,['shoulder','wrist'],3),

 ('db_lateral_raise','Dumbbell lateral raise','isolation',I,DB,['dumbbells'],['side_delts'],[],0,[],1),
 ('cable_lateral_raise','Cable lateral raise','isolation',I,CA,['cable'],['side_delts'],[],1,[],1),
 ('machine_lateral_raise','Machine lateral raise','isolation',I,MA,['lateral_raise'],['side_delts'],[],0,[],2),

 ('face_pull','Face pull','isolation',I,CA,['cable'],['rear_delts'],['upper_back'],0,[],1),
 ('db_rear_delt_fly','Dumbbell rear delt fly','isolation',I,DB,['dumbbells'],['rear_delts'],['upper_back'],0,[],1),
 ('reverse_pec_deck','Reverse pec deck','isolation',I,MA,['pec_deck'],['rear_delts'],['upper_back'],0,[],2),
 ('prone_ytw','Prone Y-T-W raise','isolation',I,BW,[],['rear_delts'],['side_delts','upper_back'],0,[],4),

 ('cable_fly','Cable fly','isolation',I,CA,['cable'],['chest'],['front_delts'],0,['shoulder'],2),
 ('db_fly','Dumbbell fly','isolation',I,DB,['dumbbells','bench'],['chest'],['front_delts'],0,['shoulder'],2),
 ('pec_deck','Pec deck','isolation',I,MA,['pec_deck'],['chest'],['front_delts'],0,[],2),

 ('leg_extension','Leg extension','isolation',I,MA,['leg_extension'],['quads'],[],0,['knee'],2),

 ('lying_leg_curl','Lying leg curl','isolation',I,MA,['lying_leg_curl'],['hamstrings'],[],0,[],1),
 ('seated_leg_curl','Seated leg curl','isolation',I,MA,['seated_leg_curl'],['hamstrings'],[],0,[],1),
 ('db_leg_curl','Dumbbell leg curl (on bench)','isolation',I,DB,['dumbbells','bench'],['hamstrings'],[],0,[],3),
 ('slider_leg_curl','Slider leg curl','isolation',I,BW,[],['hamstrings'],['glutes'],0,[],3),
 ('nordic_curl','Nordic curl','isolation',I,BW,[],['hamstrings'],[],0,['knee'],4),

 ('standing_calf_raise','Standing calf raise (machine)','isolation',I,MA,['standing_calf'],['calves'],[],0,[],1),
 ('seated_calf_raise','Seated calf raise','isolation',I,MA,['seated_calf'],['calves'],[],0,[],2),
 ('leg_press_calf_raise','Calf raise on leg press','isolation',I,MA,['leg_press'],['calves'],[],0,[],3),
 ('db_calf_raise','Single-leg dumbbell calf raise','isolation',I,DB,['dumbbells'],['calves'],[],1,[],2),
 ('bw_calf_raise','Single-leg calf raise (bodyweight)','isolation',I,BW,[],['calves'],[],1,[],3),

 ('cable_kickback','Cable glute kickback','isolation',I,CA,['cable'],['glutes'],[],1,[],3),
 ('hip_abduction','Hip abduction machine','isolation',I,MA,['hip_abduction'],['glutes'],[],0,[],3),
 ('hip_adduction','Hip adduction machine','isolation',I,MA,['hip_adduction'],['adductors'],[],0,[],4),
 ('db_shrug','Dumbbell shrug','isolation',I,DB,['dumbbells'],['upper_back'],[],0,[],4),

 ('hanging_leg_raise','Hanging leg raise','core',I,BW,['pullup_bar'],['abs'],[],0,['shoulder'],1),
 ('cable_crunch','Cable crunch','core',I,CA,['cable'],['abs'],[],0,[],1),
 ('pallof_press','Pallof press','core',I,CA,['cable'],['abs'],[],1,[],2),
 ('plank','Plank (seconds)','core',I,BW,[],['abs'],[],0,[],2),
 ('dead_bug','Dead bug','core',I,BW,[],['abs'],[],0,[],3),
 ('side_plank','Side plank (seconds)','core',I,BW,[],['abs'],[],1,[],3),
 ('lying_leg_raise','Lying leg raise','core',I,BW,[],['abs'],[],0,['lower_back'],3),

 ('farmers_carry','Farmer\'s carry (metres)','carry',C,DB,['dumbbells'],['upper_back','abs'],['glutes'],0,[],3),
 # Added with the per-machine equipment list. Low priority, so generated programs stay as they were.
 ('smith_bench','Smith machine bench press','h_push',C,MA,['smith_machine','bench'],['chest'],['triceps','front_delts'],0,['shoulder'],4),
 ('smith_shoulder_press','Smith machine shoulder press','v_push',C,MA,['smith_machine','bench'],['front_delts'],['triceps','side_delts'],0,['shoulder'],4),
 ('machine_incline_press','Machine incline press','h_push',C,MA,['incline_press'],['chest'],['front_delts','triceps'],0,[],4),
 ('t_bar_row','T-bar row','h_pull',C,MA,['t_bar_row'],['upper_back','lats'],['biceps','rear_delts'],0,['lower_back'],4),
 ('machine_hip_thrust','Hip thrust machine','hinge',C,MA,['hip_thrust'],['glutes'],['hamstrings'],0,[],4),
 ('machine_glute_kickback','Glute kickback machine','isolation',I,MA,['glute_kickback'],['glutes'],['hamstrings'],1,[],4),
 ('machine_triceps_press','Seated dip machine','isolation',I,MA,['triceps_press'],['triceps'],['chest'],0,['elbow'],4),
 ('machine_triceps_ext','Machine triceps extension','isolation',I,MA,['triceps_extension'],['triceps'],[],0,['elbow'],4),
 ('machine_crunch','Ab crunch machine','core',I,MA,['ab_crunch'],['abs'],[],0,[],4),
]
out = []
for r in rows:
    id_, name, pattern, typ, lt, eq, pm, sm, uni, stress, prio = r
    out.append(dict(id=id_, name=name, pattern=pattern, type=typ, loadType=lt, equipment=eq,
                    primaryMuscles=pm, secondaryMuscles=sm, unilateral=bool(uni), stress=stress, priority=prio))
    if id_ in ('plank', 'side_plank'): out[-1]['repUnit'] = 'sec'
    if id_ == 'farmers_carry': out[-1]['repUnit'] = 'm'
ids = [o['id'] for o in out]
assert len(ids) == len(set(ids)), 'duplicate ids'
json.dump(out, open('src/data/exercises.json', 'w'), indent=1)
print(len(out), 'exercises')
