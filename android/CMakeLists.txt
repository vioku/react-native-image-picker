cmake_minimum_required(VERSION 3.13)
project(vioku_reactnativeimagepicker)

set(PACKAGE_NAME vioku_reactnativeimagepicker)
set(CMAKE_CXX_STANDARD 20)

# Define C++ library and add all sources
add_library(${PACKAGE_NAME} SHARED src/main/cpp/cpp-adapter.cpp)

# Add Nitrogen specs :)
include(${CMAKE_SOURCE_DIR}/../nitrogen/generated/android/vioku_reactnativeimagepicker+autolinking.cmake)

# Set up local includes
include_directories("src/main/cpp" "../cpp")

# Android 15+ 16KB memory page size alignment
target_link_options(${PACKAGE_NAME} PRIVATE "-Wl,-z,max-page-size=16384")

find_library(LOG_LIB log)

# Link all libraries together
target_link_libraries(
        ${PACKAGE_NAME}
        ${LOG_LIB}
        android # <-- Android core
)
