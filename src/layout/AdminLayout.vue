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
        <el-menu-item index="/customer-service">
          <el-icon><ChatDotRound /></el-icon>
          <span>客服工作台</span>
          <!-- 全部会话未读总量角标；未读总量不可统计时用「新消息」兜底提示 -->
          <span v-if="customerServiceStore.totalUnread > 0" class="menu-unread-badge">
            {{ customerServiceStore.totalUnread > 99 ? '99+' : customerServiceStore.totalUnread }}
          </span>
          <span v-else-if="customerServiceStore.hasNewMessage" class="menu-new-tip">新消息</span>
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
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChatDotRound, Dish, Tickets } from '@element-plus/icons-vue';
import { useCustomerServiceStore } from '../store/customerService';
import { useUserStore } from '../store/user';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
// 全局客服通知 Store：管理端任意页面都监听用户新消息并更新未读总量
const customerServiceStore = useCustomerServiceStore();

// 当前高亮菜单项跟随路由路径
const activeMenu = computed(() => route.path);

// 顶部栏标题跟随当前路由 meta.title（菜品管理 / 订单管理）
const pageTitle = computed(() => route.meta.title || '菜品管理');

// 进入后台布局即建立全局客服 WebSocket 并同步未读总量（不依赖是否打开客服工作台）
onMounted(() => {
  customerServiceStore.start();
});

// 离开后台布局（退出登录 / 回到登录页）时关闭全局连接并清空未读状态
onBeforeUnmount(() => {
  customerServiceStore.stop();
});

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

/* 侧边栏「客服工作台」未读总量红色角标，自动靠右对齐 */
.menu-unread-badge {
  margin-left: auto;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background-color: #f56c6c;
  color: #fff;
  font-size: 11px;
  line-height: 18px;
  text-align: center;
  box-sizing: border-box;
}

/* 未读数不可用时的新消息文字提示 */
.menu-new-tip {
  margin-left: auto;
  padding: 1px 6px;
  border-radius: 8px;
  background-color: rgba(245, 108, 108, 0.16);
  color: #f56c6c;
  font-size: 11px;
  line-height: 16px;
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
