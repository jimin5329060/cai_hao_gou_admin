// 应用入口：创建 Vue 实例，装配路由、状态管理与 UI 组件库
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ElementPlus from 'element-plus';
// Element Plus 样式文件，必须引入否则组件无样式
import 'element-plus/dist/index.css';
// 中文语言包：让组件内置文案（如分页、确认框按钮）显示为中文
import zhCn from 'element-plus/es/locale/lang/zh-cn';

import App from './App.vue';
import router from './router';
import './styles/index.css';

// 创建 Vue 应用实例
const app = createApp(App);

// 安装 Pinia：全局状态管理（保存登录 token 与管理员信息）
app.use(createPinia());
// 安装 Vue Router：页面路由与登录守卫
app.use(router);
// 安装 Element Plus，并指定中文语言包
app.use(ElementPlus, { locale: zhCn });

// 挂载到 index.html 的 #app 节点
app.mount('#app');
