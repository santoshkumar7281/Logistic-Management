package com.logitrack.mapper;

import com.logitrack.dto.AuthDtos.UserSummaryDto;
import com.logitrack.entity.User;
import org.springframework.stereotype.Component;

@Component
public class UserMapper {

    public UserSummaryDto toSummaryDto(User user) {
        if (user == null) {
            return null;
        }
        return new UserSummaryDto(
                user.getUserId(),
                user.getFullName(),
                user.getEmail(),
                Boolean.TRUE.equals(user.getEmailVerified()),
                user.getPhone(),
                Boolean.TRUE.equals(user.getPhoneVerified()),
                user.getRole(),
                user.getProfileImage(),
                user.getIsActive(),
                user.getCreatedAt()
        );
    }
}
