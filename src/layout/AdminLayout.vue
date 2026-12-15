<!--
  管理后台主布局
  左侧导航（菜品管理 / 订单管理）+ 顶部栏（管理员信息、退出登录）+ 内容区。
  子页面通过 <router-view> 渲染在内容区。
-->
<template>
  <el-container class="admin-layout">
    <!-- 左侧导航栏 -->
    <el-aside width="200px" class="sidebar">
      <div class="brand">
        <span class="brand-dot"></span>
        <span>菜好购后台</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        router
        background-color="#1f2d3d"
        text-color="#bfcbd9"
        active-text-color="#00b578"
      >
        <el-menu-item index="/dishes">
          <el-icon><Dish /></el-icon>
          <span>菜品管理</span>
        </el-menu-item>
        <el-menu-item index="/orders">
          <el-icon><Tickets /></el-icon>
          <span>订单管理</span>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <!-- 顶部栏 -->
      <el-header class="topbar">
        <div class="page-title">{{ pageTitle }}</div>
        <div class="user-area">
          <span class="user-name">{{ userStore.displayName }}</span>
          <el-button link type="danger" @click="handleLogout">退出登录</el-button>
        </div>
      </el-header>

      <!-- 内容区 -->
      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Dish, Tickets } from '@element-plus/icons-vue';
import { useUserStore } from '../store/user';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

// 当前高亮菜单项跟随路由路径
const activeMenu = computed(() => route.path);

// 顶部栏标题跟随当前路由 meta.title（菜品管理 / 订单管理）
const pageTitle = computed(() => route.meta.title || '菜品管理');

/**
 * 退出登录：清空登录态并回到登录页。
 */
function handleLogout() {
  userStore.logout();
  router.push('/login');
}
</script>

<style scoped>
.admin-layout {
  height: 100%;
}

.sidebar {
  background-color: #1f2d3d;
  color: #fff;
}

.brand {
  height: 60px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 20px;
  font-size: 16px;
  font-weight: 600;
  color: #fff;
}

.brand-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background-color: #00b578;
}

.sidebar :deep(.el-menu) {
  border-right: none;
}

.topbar {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #fff;
  border-bottom: 1px solid #ebeef5;
}

.page-title {
  font-size: 18px;
  font-weight: 600;
  color: #1d2129;
}

.user-area {
  display: flex;
  align-items: center;
  gap: 12px;
}

.user-name {
  font-size: 14px;
  color: #606266;
}

.main {
  background-color: #f5f7fa;
  padding: 20px;
  overflow-y: auto;
}
</style>
