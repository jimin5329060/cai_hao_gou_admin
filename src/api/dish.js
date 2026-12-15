// 管理端菜品接口模块
// 对应后端 /api/v1/admin/dishes/*（均需管理员 token，拦截器会自动附带）。
import request from './request';

/**
 * 获取全部菜品列表（管理端，含已下架）。
 * @returns {Promise<Array<object>>} 菜品数组
 */
export function listAdminDishes() {
  return request.get('/admin/dishes');
}

/**
 * 上架新菜品。
 * @param {object} data 菜品信息：name/image/price/unit/weight_g/category/description/stock
 * @returns {Promise<object>} 新建的菜品
 */
export function createDish(data) {
  return request.post('/admin/dishes', data);
}

/**
 * 编辑菜品（只传需要修改的字段）。
 * @param {number} id 菜品 id
 * @param {object} data 需要修改的字段
 * @returns {Promise<object>} 更新后的菜品
 */
export function updateDish(id, data) {
  return request.put(`/admin/dishes/${id}`, data);
}

/**
 * 下架菜品（逻辑下架，is_active 置为 false）。
 * @param {number} id 菜品 id
 * @returns {Promise<object>} 下架后的菜品
 */
export function removeDish(id) {
  return request.delete(`/admin/dishes/${id}`);
}

/**
 * 修改菜品上下架状态（支持下架后重新上架）。
 * @param {number} id 菜品 id
 * @param {boolean} isActive true 上架 / false 下架
 * @returns {Promise<object>} 更新后的菜品
 */
export function updateDishStatus(id, isActive) {
  return request.patch(`/admin/dishes/${id}/status`, { is_active: isActive });
}

/**
 * 上传菜品图片。
 * 注意：不手动设置 Content-Type，让浏览器自动带上 multipart 边界。
 * @param {File} file 图片文件
 * @returns {Promise<{url: string}>} 图片可访问地址
 */
export function uploadDishImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  return request.post('/admin/dishes/upload', formData);
}
