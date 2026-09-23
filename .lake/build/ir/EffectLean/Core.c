// Lean compiler output
// Module: EffectLean.Core
// Imports: public import Init public meta import Init
#include <lean/lean.h>
#if defined(__clang__)
#pragma clang diagnostic ignored "-Wunused-parameter"
#pragma clang diagnostic ignored "-Wunused-label"
#elif defined(__GNUC__) && !defined(__CLANG__)
#pragma GCC diagnostic ignored "-Wunused-parameter"
#pragma GCC diagnostic ignored "-Wunused-label"
#pragma GCC diagnostic ignored "-Wunused-but-set-variable"
#endif
#ifdef __cplusplus
extern "C" {
#endif
lean_object* lean_nat_add(lean_object*, lean_object*);
LEAN_EXPORT lean_object* lp_effect_x2dlean_EffectLean_countPred___redArg(lean_object*, lean_object*);
LEAN_EXPORT lean_object* lp_effect_x2dlean_EffectLean_countPred(lean_object*, lean_object*, lean_object*);
LEAN_EXPORT lean_object* lp_effect_x2dlean___private_EffectLean_Core_0__EffectLean_countPred_match__1_splitter___redArg(lean_object*, lean_object*, lean_object*);
LEAN_EXPORT lean_object* lp_effect_x2dlean___private_EffectLean_Core_0__EffectLean_countPred_match__1_splitter(lean_object*, lean_object*, lean_object*, lean_object*, lean_object*);
LEAN_EXPORT lean_object* lp_effect_x2dlean_EffectLean_countPred___redArg(lean_object* v_l_1_, lean_object* v_p_2_){
_start:
{
if (lean_obj_tag(v_l_1_) == 0)
{
lean_object* v___x_3_; 
lean_dec_ref(v_p_2_);
v___x_3_ = lean_unsigned_to_nat(0u);
return v___x_3_;
}
else
{
lean_object* v_head_4_; lean_object* v_tail_5_; lean_object* v___y_7_; lean_object* v___x_10_; uint8_t v___x_11_; 
v_head_4_ = lean_ctor_get(v_l_1_, 0);
lean_inc(v_head_4_);
v_tail_5_ = lean_ctor_get(v_l_1_, 1);
lean_inc(v_tail_5_);
lean_dec_ref_known(v_l_1_, 2);
lean_inc_ref(v_p_2_);
v___x_10_ = lean_apply_1(v_p_2_, v_head_4_);
v___x_11_ = lean_unbox(v___x_10_);
if (v___x_11_ == 0)
{
lean_object* v___x_12_; 
v___x_12_ = lean_unsigned_to_nat(0u);
v___y_7_ = v___x_12_;
goto v___jp_6_;
}
else
{
lean_object* v___x_13_; 
v___x_13_ = lean_unsigned_to_nat(1u);
v___y_7_ = v___x_13_;
goto v___jp_6_;
}
v___jp_6_:
{
lean_object* v___x_8_; lean_object* v___x_9_; 
v___x_8_ = lp_effect_x2dlean_EffectLean_countPred___redArg(v_tail_5_, v_p_2_);
v___x_9_ = lean_nat_add(v___y_7_, v___x_8_);
lean_dec(v___x_8_);
return v___x_9_;
}
}
}
}
LEAN_EXPORT lean_object* lp_effect_x2dlean_EffectLean_countPred(lean_object* v_00_u03b1_14_, lean_object* v_l_15_, lean_object* v_p_16_){
_start:
{
lean_object* v___x_17_; 
v___x_17_ = lp_effect_x2dlean_EffectLean_countPred___redArg(v_l_15_, v_p_16_);
return v___x_17_;
}
}
LEAN_EXPORT lean_object* lp_effect_x2dlean___private_EffectLean_Core_0__EffectLean_countPred_match__1_splitter___redArg(lean_object* v_l_18_, lean_object* v_h__1_19_, lean_object* v_h__2_20_){
_start:
{
if (lean_obj_tag(v_l_18_) == 0)
{
lean_object* v___x_21_; lean_object* v___x_22_; 
lean_dec(v_h__2_20_);
v___x_21_ = lean_box(0);
v___x_22_ = lean_apply_1(v_h__1_19_, v___x_21_);
return v___x_22_;
}
else
{
lean_object* v_head_23_; lean_object* v_tail_24_; lean_object* v___x_25_; 
lean_dec(v_h__1_19_);
v_head_23_ = lean_ctor_get(v_l_18_, 0);
lean_inc(v_head_23_);
v_tail_24_ = lean_ctor_get(v_l_18_, 1);
lean_inc(v_tail_24_);
lean_dec_ref_known(v_l_18_, 2);
v___x_25_ = lean_apply_2(v_h__2_20_, v_head_23_, v_tail_24_);
return v___x_25_;
}
}
}
LEAN_EXPORT lean_object* lp_effect_x2dlean___private_EffectLean_Core_0__EffectLean_countPred_match__1_splitter(lean_object* v_00_u03b1_26_, lean_object* v_motive_27_, lean_object* v_l_28_, lean_object* v_h__1_29_, lean_object* v_h__2_30_){
_start:
{
if (lean_obj_tag(v_l_28_) == 0)
{
lean_object* v___x_31_; lean_object* v___x_32_; 
lean_dec(v_h__2_30_);
v___x_31_ = lean_box(0);
v___x_32_ = lean_apply_1(v_h__1_29_, v___x_31_);
return v___x_32_;
}
else
{
lean_object* v_head_33_; lean_object* v_tail_34_; lean_object* v___x_35_; 
lean_dec(v_h__1_29_);
v_head_33_ = lean_ctor_get(v_l_28_, 0);
lean_inc(v_head_33_);
v_tail_34_ = lean_ctor_get(v_l_28_, 1);
lean_inc(v_tail_34_);
lean_dec_ref_known(v_l_28_, 2);
v___x_35_ = lean_apply_2(v_h__2_30_, v_head_33_, v_tail_34_);
return v___x_35_;
}
}
}
lean_object* initialize_Init(uint8_t builtin);
lean_object* initialize_Init(uint8_t builtin);
void lean_initialize_runtime_module();
static bool _G_initialized = false;
LEAN_EXPORT lean_object* initialize_effect_x2dlean_EffectLean_Core(uint8_t builtin) {
lean_object * res;
if (_G_initialized) return lean_io_result_mk_ok(lean_box(0));
_G_initialized = true;
lean_initialize_runtime_module();
res = initialize_Init(builtin);
if (lean_io_result_is_error(res)) return res;
lean_dec_ref(res);
res = initialize_Init(builtin);
if (lean_io_result_is_error(res)) return res;
lean_dec_ref(res);
return lean_io_result_mk_ok(lean_box(0));
}
#ifdef __cplusplus
}
#endif
