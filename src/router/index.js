// 路由配置与登录守卫
// 页面结构：/login 登录页；其余页面挂在 AdminLayout 下，需要登录才能访问。
import { createRouter, createWebHistory } from 'vue-router';
import { getToken } from '../utils/authStorage';

const routes = [
  {
    path: '/login',
    name: 'Login',
    // 懒加载登录页，减少首屏体积
    component: () => import('../views/LoginView.vue'),
    meta: { title: '登录' },
  },
  {
    path: '/',
    component: () => import('../layout/AdminLayout.vue'),
    // 进入根路径默认跳到菜品管理
    redirect: '/dishes',
    children: [
      {
        path: 'dishes',
        name: 'DishManage',
        component: () => import('../views/DishManageView.vue'),
        meta: { title: '菜品管理', requiresAuth: true },
      },
      {
        path: 'orders',
        name: 'OrderManage',
        component: () => import('../views/OrderManageView.vue'),
        meta: { title: '订单管理', requiresAuth: true },
      },
      {
        path: 'customer-service',
        name: 'CustomerService',
        component: () => import('../views/CustomerServiceView.vue'),
        meta: { title: '客服工作台', requiresAuth: true },
      },
    ],
  },
  {
    // 未匹配到的路径统一回到首页
    path: '/:pathMatch(.*)*',
    redirect: '/dishes',
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

// 全局前置守卫：控制登录态与页面标题
router.beforeEach((to) => {
  const token = getToken();

  // 需要登录的页面：无 token 直接跳登录页
  if (to.meta.requiresAuth && !token) {
    return { path: '/login' };
  }

  // 已登录用户访问登录页时，直接回菜品管理
  if (to.path === '/login' && token) {
    return { path: '/dishes' };
  }

  // 设置浏览器标签标题
  if (to.meta.title) {
    document.title = `${to.meta.title} · 菜好记管理后台`;
  }
  return true;
});

export default router;
