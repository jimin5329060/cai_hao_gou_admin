<!--
  应用根组件
  仅承载路由出口：<router-view> 会根据当前地址渲染登录页或后台布局页。
  全局样式与 Element Plus 已在 main.js 中装配。
-->
<template>
  <router-view />
</template>

<script setup>
// 根组件无需额外逻辑，仅提供路由出口容器
</script>
