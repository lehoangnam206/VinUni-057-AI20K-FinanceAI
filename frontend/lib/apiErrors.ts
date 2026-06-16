export async function getApiErrorMessage(response: Response) {
  let detail = "";

  try {
    const data = await response.json();
    detail = typeof data?.detail === "string" ? data.detail : "";
  } catch {
    // Response body is not JSON or has already been consumed.
  }

  if (response.status === 401) {
    return "Phiên đăng nhập đã hết hạn hoặc chưa đăng nhập. Vui lòng đăng nhập lại.";
  }

  if (response.status === 403) {
    return "Tài khoản hiện tại không có quyền sử dụng chức năng này.";
  }

  if (response.status >= 500) {
    return "Máy chủ đang lỗi khi xử lý câu hỏi. Hãy kiểm tra backend và kết nối cơ sở dữ liệu.";
  }

  return detail || "Không thể xử lý yêu cầu chatbot.";
}
